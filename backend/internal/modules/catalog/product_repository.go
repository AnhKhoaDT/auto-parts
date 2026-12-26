package catalog

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"autoparts-backend/internal/platform/slug"
	"github.com/google/uuid"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// ListProducts queries spare parts filtered by vehicle compatibility, category, brand, or search.
func (r *pgRepo) ListProducts(ctx context.Context, f ProductFilter) ([]Product, error) {
	limit := f.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset := f.Offset
	if offset < 0 {
		offset = 0
	}

	query := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name, p.seller_id, s.shop_name, s.slug,
			p.grade, p.retail_price, p.wholesale_price,
			COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		JOIN sellers s ON p.seller_id = s.id
		LEFT JOIN product_vehicle_compatibilities pvc ON p.id = pvc.product_id
		LEFT JOIN vehicles v ON pvc.vehicle_id = v.id
		WHERE p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
		  AND ($1::uuid IS NULL OR pvc.vehicle_id = $1)
		  AND ($2::text IS NULL OR c.slug = $2)
		  AND ($3::text IS NULL OR b.slug = $3)
		  AND ($4::text IS NULL OR p.name ILIKE '%' || $4 || '%' OR p.oem_number ILIKE '%' || $4 || '%' OR p.sku ILIKE '%' || $4 || '%')
		  AND ($7::text IS NULL OR LOWER(v.make) = LOWER($7))
		  AND ($8::text IS NULL OR LOWER(v.model) = LOWER($8))
		  AND ($9::int = 0 OR $9 BETWEEN v.year_from AND v.year_to)
		GROUP BY p.id, b.name, c.name, s.shop_name, s.slug
		ORDER BY p.created_at DESC
		LIMIT $5 OFFSET $6
	`

	rows, err := r.pool.Query(ctx, query, f.VehicleID, f.CategorySlug, f.BrandSlug, f.Search, limit, offset, f.Make, f.Model, f.Year)
	if err != nil {
		return nil, fmt.Errorf("list products: %w", err)
	}
	defer rows.Close()

	products := []Product{}
	for rows.Next() {
		var p Product
		if err := rows.Scan(
			&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
			&p.CategoryID, &p.CategoryName, &p.SellerID, &p.SellerName, &p.SellerSlug,
			&p.Grade, &p.RetailPrice, &p.WholesalePrice,
			&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, p)
	}
	if err := r.attachStats(ctx, pointers(products)); err != nil {
		return nil, err
	}
	return products, nil
}

// ListAdminProducts returns paginated (50/page) products with shelf metadata in a single JOIN query.
func (r *pgRepo) ListAdminProducts(ctx context.Context, f AdminProductFilter) (*PaginatedProducts, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 50
	}
	offset := (f.Page - 1) * f.Limit
	if shop := sellerScope(ctx); shop != nil {
		f.SellerID = shop
	}

	var (
		total             int
		products          = make([]Product, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM products p
			WHERE ($1::uuid IS NULL OR p.category_id = $1)
			  AND ($4::uuid IS NULL OR p.brand_id = $4)
			  AND ($5::uuid IS NULL OR p.seller_id = $5)
			  AND ($2 = '' OR (
				($2 = 'OUT' AND p.stock_quantity <= 0) OR
				($2 = 'LOW' AND p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_threshold) OR
				($2 = 'NORMAL' AND p.stock_quantity > p.min_stock_threshold)
			  ))
			  AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.oem_number ILIKE '%' || $3 || '%' OR p.sku ILIKE '%' || $3 || '%' OR p.warehouse_location ILIKE '%' || $3 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, f.CategoryID, f.StockStatus, f.Search, f.BrandID, f.SellerID).Scan(&total); err != nil {
			countErr = fmt.Errorf("count admin products: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT 
				p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
				p.category_id, c.name AS category_name,
				COALESCE(p.seller_id, '00000000-0000-0000-0000-000000000000'), COALESCE(s.shop_name, ''), COALESCE(s.slug, ''), p.grade, p.retail_price, p.wholesale_price,
				COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.min_stock_threshold, p.warehouse_location,
				p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
				p.created_at, p.updated_at, p.moderation_status, p.moderation_reason
			FROM products p
			JOIN brands b ON p.brand_id = b.id
			JOIN categories c ON p.category_id = c.id
			LEFT JOIN sellers s ON p.seller_id = s.id
			WHERE ($1::uuid IS NULL OR p.category_id = $1)
			  AND ($6::uuid IS NULL OR p.brand_id = $6)
			  AND ($7::uuid IS NULL OR p.seller_id = $7)
			  AND ($2 = '' OR (
				($2 = 'OUT' AND p.stock_quantity <= 0) OR
				($2 = 'LOW' AND p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_threshold) OR
				($2 = 'NORMAL' AND p.stock_quantity > p.min_stock_threshold)
			  ))
			  AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.oem_number ILIKE '%' || $3 || '%' OR p.sku ILIKE '%' || $3 || '%' OR p.warehouse_location ILIKE '%' || $3 || '%')
			ORDER BY p.updated_at DESC
			LIMIT $4 OFFSET $5
		`
		rows, err := r.pool.Query(ctx, dataQuery, f.CategoryID, f.StockStatus, f.Search, f.Limit, offset, f.BrandID, f.SellerID)
		if err != nil {
			listErr = fmt.Errorf("query admin products: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var p Product
			if err := rows.Scan(
				&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
				&p.CategoryID, &p.CategoryName, &p.SellerID, &p.SellerName, &p.SellerSlug, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
				&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
				&p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
				&p.CreatedAt, &p.UpdatedAt, &p.ModerationStatus, &p.ModerationReason,
			); err != nil {
				listErr = fmt.Errorf("scan admin product: %w", err)
				return
			}
			products = append(products, p)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	totalPages := (total + f.Limit - 1) / f.Limit
	if totalPages < 1 {
		totalPages = 1
	}
	return &PaginatedProducts{
		Products:   products,
		Total:      total,
		Page:       f.Page,
		Limit:      f.Limit,
		TotalPages: totalPages,
	}, nil
}

// CreateProduct inserts a new spare part SKU into PostgreSQL.
func (r *pgRepo) CreateProduct(ctx context.Context, in CreateProductInput) (*Product, error) {
	if in.Grade == "" {
		in.Grade = "OEM_GENUINE"
	}
	if in.MinStockThreshold == nil {
		threshold := 10
		in.MinStockThreshold = &threshold
	}
	if in.WarehouseLocation == "" {
		in.WarehouseLocation = "HCM-A1-K01"
	}
	if in.WarrantyMonths == nil {
		months := 12
		in.WarrantyMonths = &months
	}
	slug := strings.TrimSpace(in.Slug)
	if slug == "" {
		slug = strings.ToLower(strings.ReplaceAll(strings.TrimSpace(in.SKU), " ", "-")) + "-" + uuid.New().String()[:6]
	}

	query := `
		INSERT INTO products (
			oem_number, sku, name, slug, brand_id, category_id, grade,
			retail_price, wholesale_price, original_price, stock_quantity, min_stock_threshold,
			warehouse_location, warranty_months, image_url, video_url, description, seller_id, moderation_status
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, COALESCE($18, platform_seller_id()),
			CASE WHEN $18::uuid IS NULL OR $18::uuid = platform_seller_id() THEN 'APPROVED' ELSE 'PENDING' END)
		RETURNING id
	`
	var id uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		in.OEMNumber, in.SKU, in.Name, slug, in.BrandID, in.CategoryID, in.Grade,
		in.RetailPrice, in.WholesalePrice, in.OriginalPrice, in.StockQuantity, in.MinStockThreshold,
		in.WarehouseLocation, in.WarrantyMonths, in.ImageURL, in.VideoURL, in.Description, sellerScope(ctx),
	).Scan(&id)
	if err != nil {
		return nil, fmt.Errorf("insert product: %w", err)
	}
	return r.getAdminProductByID(ctx, id)
}

// UpdateProduct updates an existing spare part SKU and shelf metadata.
func (r *pgRepo) UpdateProduct(ctx context.Context, id uuid.UUID, in UpdateProductInput) (*Product, error) {
	query := `
		UPDATE products SET
			oem_number = COALESCE($2, oem_number),
			sku = COALESCE($3, sku),
			name = COALESCE($4, name),
			brand_id = COALESCE($5, brand_id),
			category_id = COALESCE($6, category_id),
			grade = COALESCE($7, grade),
			retail_price = COALESCE($8, retail_price),
			wholesale_price = COALESCE($9, wholesale_price),
			original_price = COALESCE($10, original_price),
			stock_quantity = COALESCE($11, stock_quantity),
			min_stock_threshold = COALESCE($12, min_stock_threshold),
			warehouse_location = COALESCE($13, warehouse_location),
			warranty_months = COALESCE($14, warranty_months),
			image_url = COALESCE($15, image_url),
			video_url = COALESCE($16, video_url),
			description = COALESCE($17, description),
			is_active = COALESCE($18, is_active),
			moderation_status = CASE WHEN $19::boolean AND seller_id <> platform_seller_id() AND (
					COALESCE($4, name) <> name
					OR COALESCE($15, image_url, '') <> COALESCE(image_url, '')
					OR COALESCE($16, video_url, '') <> COALESCE(video_url, '')
					OR COALESCE($17, description, '') <> COALESCE(description, ''))
				THEN 'PENDING' ELSE moderation_status END,
			updated_at = NOW()
		WHERE id = $1
		RETURNING id
	`
	var updatedID uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		id, in.OEMNumber, in.SKU, in.Name, in.BrandID, in.CategoryID, in.Grade,
		in.RetailPrice, in.WholesalePrice, in.OriginalPrice, in.StockQuantity, in.MinStockThreshold,
		in.WarehouseLocation, in.WarrantyMonths, in.ImageURL, in.VideoURL, in.Description, in.IsActive, sellerScope(ctx) != nil,
	).Scan(&updatedID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("update product: %w", err)
	}
	return r.getAdminProductByID(ctx, updatedID)
}

// AdjustProductStock atomically updates stock quantity and shelf bin location.
func (r *pgRepo) AdjustProductStock(ctx context.Context, id uuid.UUID, in AdjustStockInput) (*Product, error) {
	query := `
		UPDATE products SET
			stock_quantity = CASE
				WHEN $2::int IS NOT NULL THEN GREATEST(0, $2::int)
				WHEN $3::int IS NOT NULL THEN GREATEST(0, stock_quantity + $3::int)
				ELSE stock_quantity
			END,
			warehouse_location = COALESCE($4, warehouse_location),
			min_stock_threshold = COALESCE($5, min_stock_threshold),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id
	`
	adjusted, err := r.adjustTierStock(ctx, id, in)
	if err != nil {
		return nil, err
	}
	if adjusted {
		in.StockQuantity, in.Delta = nil, nil
	}
	var updatedID uuid.UUID
	err = r.pool.QueryRow(ctx, query, id, in.StockQuantity, in.Delta, in.WarehouseLocation, in.MinStockThreshold).Scan(&updatedID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("adjust product stock: %w", err)
	}
	if adjusted {
		if err := r.syncProductStock(ctx, updatedID); err != nil {
			return nil, err
		}
	}
	return r.getAdminProductByID(ctx, updatedID)
}

// DeleteProduct deletes a product record from PostgreSQL.
func (r *pgRepo) DeleteProduct(ctx context.Context, id uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM products WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrProductNotFound
	}
	return nil
}

func (r *pgRepo) getAdminProductByID(ctx context.Context, id uuid.UUID) (*Product, error) {
	query := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name,
				COALESCE(p.seller_id, '00000000-0000-0000-0000-000000000000'), COALESCE(s.shop_name, ''), COALESCE(s.slug, ''), p.grade, p.retail_price, p.wholesale_price,
			COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.min_stock_threshold, p.warehouse_location,
			p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
			p.created_at, p.updated_at, p.moderation_status, p.moderation_reason
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		LEFT JOIN sellers s ON p.seller_id = s.id
		WHERE p.id = $1
	`
	var p Product
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.SellerID, &p.SellerName, &p.SellerSlug, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
		&p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
		&p.CreatedAt, &p.UpdatedAt, &p.ModerationStatus, &p.ModerationReason,
	)
	if err != nil {
		return nil, fmt.Errorf("get admin product by id: %w", err)
	}
	return &p, nil
}

// ListFitmentMatrix returns paginated (50/page) products with batch-loaded compatible vehicles.
func (r *pgRepo) ListFitmentMatrix(ctx context.Context, search string, page, limit int) (*PaginatedFitment, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := (page - 1) * limit

	var (
		total             int
		items             = make([]FitmentPartItem, 0)
		productIDs        = make([]uuid.UUID, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM products p
			WHERE ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.oem_number ILIKE '%' || $1 || '%' OR p.sku ILIKE '%' || $1 || '%') AND ($2::uuid IS NULL OR p.seller_id = $2)
		`
		if err := r.pool.QueryRow(ctx, countQuery, search, sellerScope(ctx)).Scan(&total); err != nil {
			countErr = fmt.Errorf("count fitment products: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT 
				p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
				p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
				COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.min_stock_threshold, p.warehouse_location,
				p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
				p.created_at, p.updated_at
			FROM products p
			JOIN brands b ON p.brand_id = b.id
			JOIN categories c ON p.category_id = c.id
			WHERE ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.oem_number ILIKE '%' || $1 || '%' OR p.sku ILIKE '%' || $1 || '%') AND ($4::uuid IS NULL OR p.seller_id = $4)
			ORDER BY p.updated_at DESC
			LIMIT $2 OFFSET $3
		`
		rows, err := r.pool.Query(ctx, dataQuery, search, limit, offset, sellerScope(ctx))
		if err != nil {
			listErr = fmt.Errorf("query fitment products: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var p Product
			if err := rows.Scan(
				&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
				&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
				&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
				&p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
				&p.CreatedAt, &p.UpdatedAt,
			); err != nil {
				listErr = fmt.Errorf("scan fitment product: %w", err)
				return
			}
			productIDs = append(productIDs, p.ID)
			items = append(items, FitmentPartItem{
				Product:         p,
				Compatibilities: []VehicleCompatibility{},
			})
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	if len(productIDs) > 0 {
		compatQuery := `
			SELECT pvc.product_id, v.id, v.make, v.model, v.year_from, v.year_to, v.engine, v.fuel_type, pvc.position, pvc.notes
			FROM product_vehicle_compatibilities pvc
			JOIN vehicles v ON pvc.vehicle_id = v.id
			WHERE pvc.product_id = ANY($1)
			ORDER BY v.make ASC, v.model ASC
		`
		cRows, err := r.pool.Query(ctx, compatQuery, productIDs)
		if err == nil {
			defer cRows.Close()
			compatMap := make(map[uuid.UUID][]VehicleCompatibility)
			for cRows.Next() {
				var pid uuid.UUID
				var vc VehicleCompatibility
				if err := cRows.Scan(&pid, &vc.VehicleID, &vc.Make, &vc.Model, &vc.YearFrom, &vc.YearTo, &vc.Engine, &vc.FuelType, &vc.Position, &vc.Notes); err == nil {
					compatMap[pid] = append(compatMap[pid], vc)
				}
			}
			for i := range items {
				if list, ok := compatMap[items[i].ID]; ok {
					items[i].Compatibilities = list
				}
			}
		}
	}

	totalPages := (total + limit - 1) / limit
	if totalPages < 1 {
		totalPages = 1
	}
	return &PaginatedFitment{
		Items:      items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// UpsertCompatibility links or updates a vehicle compatibility mapping for a product.
func (r *pgRepo) UpsertCompatibility(ctx context.Context, productID uuid.UUID, in UpsertCompatibilityInput) error {
	query := `
		INSERT INTO product_vehicle_compatibilities (product_id, vehicle_id, position, notes)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT ON CONSTRAINT uq_product_vehicle
		DO UPDATE SET position = EXCLUDED.position, notes = EXCLUDED.notes
	`
	_, err := r.pool.Exec(ctx, query, productID, in.VehicleID, in.Position, in.Notes)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return ErrNotFound
		}
		return fmt.Errorf("upsert compatibility: %w", err)
	}
	return nil
}

// DeleteCompatibility removes a product-vehicle compatibility link.
func (r *pgRepo) DeleteCompatibility(ctx context.Context, productID, vehicleID uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM product_vehicle_compatibilities WHERE product_id = $1 AND vehicle_id = $2`, productID, vehicleID)
	if err != nil {
		return fmt.Errorf("delete compatibility: %w", err)
	}
	return nil
}

// GetProductByID fetches single product details by primary key UUID.
func (r *pgRepo) GetProductByID(ctx context.Context, id uuid.UUID) (*Product, error) {
	query := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name, p.seller_id, p.grade, p.retail_price, p.wholesale_price,
			COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		JOIN sellers s ON p.seller_id = s.id
		WHERE p.id = $1 AND p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
	`
	var p Product
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.SellerID, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
		&p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("get product by id: %w", err)
	}
	return &p, nil
}

// GetProductBySlug fetches a full product detail including brand country and vehicle compatibilities.
func (r *pgRepo) GetProductBySlug(ctx context.Context, slug string) (*ProductDetail, error) {
	productQuery := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name, p.seller_id, s.shop_name, s.slug,
			p.grade, p.retail_price, p.wholesale_price,
			COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
			p.created_at, p.updated_at, b.country AS brand_country
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		JOIN sellers s ON p.seller_id = s.id
		WHERE p.slug = $1 AND p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
	`
	var detail ProductDetail
	var p Product
	err := r.pool.QueryRow(ctx, productQuery, slug).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.SellerID, &p.SellerName, &p.SellerSlug,
		&p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
		&p.CreatedAt, &p.UpdatedAt, &detail.BrandCountry,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("get product by slug: %w", err)
	}
	detail.Product = p

	// Fetch compatible vehicle list
	compatQuery := `
		SELECT v.id, v.make, v.model, v.year_from, v.year_to, v.engine, v.fuel_type,
		       pvc.position, pvc.notes
		FROM product_vehicle_compatibilities pvc
		JOIN vehicles v ON pvc.vehicle_id = v.id
		WHERE pvc.product_id = $1
		ORDER BY v.make, v.model, v.year_from DESC
	`
	rows, err := r.pool.Query(ctx, compatQuery, p.ID)
	if err != nil {
		return nil, fmt.Errorf("list compatibilities: %w", err)
	}
	defer rows.Close()

	for rows.Next() {
		var c VehicleCompatibility
		if err := rows.Scan(
			&c.VehicleID, &c.Make, &c.Model, &c.YearFrom, &c.YearTo, &c.Engine, &c.FuelType,
			&c.Position, &c.Notes,
		); err != nil {
			return nil, fmt.Errorf("scan compatibility: %w", err)
		}
		detail.Compatibilities = append(detail.Compatibilities, c)
	}

	tiers, err := r.ListProductTiers(ctx, p.ID)
	if err == nil {
		detail.Tiers = tiers
	} else {
		detail.Tiers = make([]ProductTier, 0)
	}

	if err := r.attachStats(ctx, []*Product{&detail.Product}); err != nil {
		return nil, err
	}
	return &detail, nil
}

// ListProductTiers returns admin-managed quality/price tiers for a product.
func (r *pgRepo) ListProductTiers(ctx context.Context, productID uuid.UUID) ([]ProductTier, error) {
	query := `
		SELECT id, product_id, tier_key, name, badge, brand_name, country,
		       retail_price, wholesale_price, original_price, stock_quantity, COALESCE(reserved_quantity, 0),
		       warranty_months, durability, description, is_recommended, sort_order
		FROM product_tiers
		WHERE product_id = $1
		ORDER BY sort_order ASC, created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, productID)
	if err != nil {
		return nil, fmt.Errorf("list product tiers: %w", err)
	}
	defer rows.Close()

	tiers := make([]ProductTier, 0)
	for rows.Next() {
		var t ProductTier
		if err := rows.Scan(
			&t.ID, &t.ProductID, &t.TierKey, &t.Name, &t.Badge, &t.BrandName, &t.Country,
			&t.RetailPrice, &t.WholesalePrice, &t.OriginalPrice, &t.StockQuantity, &t.ReservedQuantity,
			&t.WarrantyMonths, &t.Durability, &t.Description, &t.IsRecommended, &t.SortOrder,
		); err != nil {
			return nil, fmt.Errorf("scan product tier: %w", err)
		}
		tiers = append(tiers, t)
	}
	return tiers, nil
}

// CreateProductTier inserts a new tier option under a product.
func (r *pgRepo) CreateProductTier(ctx context.Context, productID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error) {
	query := `
		INSERT INTO product_tiers (
			product_id, tier_key, name, badge, brand_name, country,
			retail_price, wholesale_price, original_price, stock_quantity,
			warranty_months, durability, description, is_recommended, sort_order
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
		RETURNING id, product_id, tier_key, name, badge, brand_name, country,
		          retail_price, wholesale_price, original_price, stock_quantity, COALESCE(reserved_quantity, 0),
		          warranty_months, durability, description, is_recommended, sort_order
	`
	var t ProductTier
	err := r.pool.QueryRow(ctx, query,
		productID, in.TierKey, in.Name, in.Badge, in.BrandName, in.Country,
		in.RetailPrice, in.WholesalePrice, in.OriginalPrice, in.StockQuantity,
		in.WarrantyMonths, in.Durability, in.Description, in.IsRecommended, in.SortOrder,
	).Scan(
		&t.ID, &t.ProductID, &t.TierKey, &t.Name, &t.Badge, &t.BrandName, &t.Country,
		&t.RetailPrice, &t.WholesalePrice, &t.OriginalPrice, &t.StockQuantity, &t.ReservedQuantity,
		&t.WarrantyMonths, &t.Durability, &t.Description, &t.IsRecommended, &t.SortOrder,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("create product tier: %w", err)
	}
	if err := r.syncProductStock(ctx, t.ProductID); err != nil {
		return nil, err
	}
	return &t, nil
}

// UpdateProductTier updates an existing product tier row.
func (r *pgRepo) UpdateProductTier(ctx context.Context, tierID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error) {
	query := `
		UPDATE product_tiers SET
			tier_key = $2, name = $3, badge = $4, brand_name = $5, country = $6,
			retail_price = $7, wholesale_price = $8, original_price = $9, stock_quantity = $10,
			warranty_months = $11, durability = $12, description = $13, is_recommended = $14,
			sort_order = $15, updated_at = NOW()
		WHERE id = $1
		RETURNING id, product_id, tier_key, name, badge, brand_name, country,
		          retail_price, wholesale_price, original_price, stock_quantity, COALESCE(reserved_quantity, 0),
		          warranty_months, durability, description, is_recommended, sort_order
	`
	var t ProductTier
	err := r.pool.QueryRow(ctx, query,
		tierID, in.TierKey, in.Name, in.Badge, in.BrandName, in.Country,
		in.RetailPrice, in.WholesalePrice, in.OriginalPrice, in.StockQuantity,
		in.WarrantyMonths, in.Durability, in.Description, in.IsRecommended, in.SortOrder,
	).Scan(
		&t.ID, &t.ProductID, &t.TierKey, &t.Name, &t.Badge, &t.BrandName, &t.Country,
		&t.RetailPrice, &t.WholesalePrice, &t.OriginalPrice, &t.StockQuantity, &t.ReservedQuantity,
		&t.WarrantyMonths, &t.Durability, &t.Description, &t.IsRecommended, &t.SortOrder,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("update product tier: %w", err)
	}
	if err := r.syncProductStock(ctx, t.ProductID); err != nil {
		return nil, err
	}
	return &t, nil
}

// DeleteProductTier removes a tier row by ID.
func (r *pgRepo) DeleteProductTier(ctx context.Context, tierID uuid.UUID) error {
	var productID uuid.UUID
	err := r.pool.QueryRow(ctx, `DELETE FROM product_tiers WHERE id = $1 RETURNING product_id`, tierID).Scan(&productID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("delete product tier: %w", err)
	}
	return r.syncProductStock(ctx, productID)
}

// syncProductStock sets products.stock_quantity to the sum of its tiers when it has any.
func (r *pgRepo) syncProductStock(ctx context.Context, productID uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE products SET stock_quantity = (SELECT SUM(stock_quantity) FROM product_tiers WHERE product_id = $1), updated_at = NOW()
		WHERE id = $1 AND EXISTS (SELECT 1 FROM product_tiers WHERE product_id = $1)`, productID)
	if err != nil {
		return fmt.Errorf("sync product stock: %w", err)
	}
	return nil
}

// adjustTierStock moves a tiered product to a new total by editing its tiers in order.
func (r *pgRepo) adjustTierStock(ctx context.Context, id uuid.UUID, in AdjustStockInput) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx) // nolint:errcheck
	rows, err := tx.Query(ctx, `SELECT id, stock_quantity FROM product_tiers WHERE product_id = $1 ORDER BY sort_order, id FOR UPDATE`, id)
	if err != nil {
		return false, fmt.Errorf("load tiers: %w", err)
	}
	var ids []uuid.UUID
	var qty []int
	sum := 0
	for rows.Next() {
		var tid uuid.UUID
		var q int
		if err := rows.Scan(&tid, &q); err != nil {
			rows.Close()
			return false, fmt.Errorf("scan tier: %w", err)
		}
		ids, qty, sum = append(ids, tid), append(qty, q), sum+q
	}
	rows.Close()
	if len(ids) == 0 || (in.StockQuantity == nil && in.Delta == nil) {
		return false, nil
	}
	target := sum
	if in.StockQuantity != nil {
		target = *in.StockQuantity
	} else {
		target = sum + *in.Delta
	}
	if target < 0 {
		target = 0
	}
	diff := target - sum
	if diff > 0 {
		qty[0] += diff
	}
	for i := 0; diff < 0 && i < len(qty); i++ {
		cut := min(qty[i], -diff)
		qty[i] -= cut
		diff += cut
	}
	for i, tid := range ids {
		if _, err := tx.Exec(ctx, `UPDATE product_tiers SET stock_quantity = $2, updated_at = NOW() WHERE id = $1`, tid, qty[i]); err != nil {
			return false, fmt.Errorf("update tier stock: %w", err)
		}
	}
	return true, tx.Commit(ctx)
}

// ListRelatedProducts returns other parts in the same category, excluding current product.
func (r *pgRepo) ListRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID, limit int) ([]Product, error) {
	if limit <= 0 {
		limit = 4
	}
	query := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name, p.seller_id, s.shop_name, s.slug,
			p.grade, p.retail_price, p.wholesale_price,
			COALESCE(p.original_price, 0), p.stock_quantity, COALESCE(p.reserved_quantity, 0), p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		JOIN sellers s ON p.seller_id = s.id
		WHERE p.category_id = $1 AND p.id != $2 AND p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
		ORDER BY p.created_at DESC
		LIMIT $3
	`
	rows, err := r.pool.Query(ctx, query, categoryID, excludeID, limit)
	if err != nil {
		return nil, fmt.Errorf("list related products: %w", err)
	}
	defer rows.Close()

	products := []Product{}
	for rows.Next() {
		var p Product
		if err := rows.Scan(
			&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
			&p.CategoryID, &p.CategoryName, &p.SellerID, &p.SellerName, &p.SellerSlug,
			&p.Grade, &p.RetailPrice, &p.WholesalePrice,
			&p.OriginalPrice, &p.StockQuantity, &p.ReservedQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan related product: %w", err)
		}
		products = append(products, p)
	}
	if err := r.attachStats(ctx, pointers(products)); err != nil {
		return nil, err
	}
	return products, nil
}

// BulkImportProducts upserts rows matched by SKU within a shop; dryRun only reports what would change.
func (r *pgRepo) BulkImportProducts(ctx context.Context, rows []ImportProductRow, dryRun bool) (*ImportProductsResult, error) {
	result := &ImportProductsResult{Errors: make([]ImportProductError, 0), UpdatedRows: make([]int, 0)}
	brands := make(map[string]uuid.UUID)
	if bRows, err := r.pool.Query(ctx, `SELECT id, LOWER(name), LOWER(slug) FROM brands`); err == nil {
		for bRows.Next() {
			var id uuid.UUID
			var name, slug string
			if err := bRows.Scan(&id, &name, &slug); err == nil {
				brands[name] = id
				brands[slug] = id
			}
		}
		bRows.Close()
	}

	cats := make(map[string]uuid.UUID)
	if cRows, err := r.pool.Query(ctx, `SELECT id, LOWER(name), LOWER(slug) FROM categories WHERE seller_id IS NULL OR seller_id = $1`, sellerScope(ctx)); err == nil {
		for cRows.Next() {
			var id uuid.UUID
			var name, slug string
			if err := cRows.Scan(&id, &name, &slug); err == nil {
				cats[name] = id
				cats[slug] = id
			}
		}
		cRows.Close()
	}

	seen := make(map[string]bool, len(rows))
	for _, row := range rows {
		sku := strings.TrimSpace(row.SKU)
		oem := strings.TrimSpace(row.OEMNumber)
		name := strings.TrimSpace(row.Name)
		fail := func(code, message string) {
			result.Errors = append(result.Errors, ImportProductError{Row: row.Row, SKU: sku, Code: code, Message: message})
		}
		if code, message := validateImportRow(row); code != "" {
			fail(code, message)
			continue
		}
		if seen[sku] {
			fail("DUPLICATE_IN_FILE", "sku appears more than once in this file")
			continue
		}
		seen[sku] = true
		brandID, ok := brands[strings.ToLower(strings.TrimSpace(row.Brand))]
		if !ok {
			fail("BRAND_NOT_FOUND", "brand not found: "+row.Brand)
			continue
		}
		catID, ok := cats[strings.ToLower(strings.TrimSpace(row.Category))]
		if !ok {
			fail("CATEGORY_NOT_FOUND", "category not found: "+row.Category)
			continue
		}
		grade := strings.ToUpper(strings.TrimSpace(row.Grade))

		existingID, err := r.findImportTarget(ctx, sku, sellerScope(ctx))
		if errors.Is(err, errAmbiguousSKU) {
			fail("AMBIGUOUS_SKU", err.Error())
			continue
		}
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("find sku %s: %w", sku, err)
		}
		if err == nil {
			if !dryRun {
				if _, uErr := r.pool.Exec(
					ctx,
					`UPDATE products
					 SET oem_number = $2, name = $3::text, brand_id = $4, category_id = $5, grade = COALESCE(NULLIF($6, ''), grade),
					     retail_price = $7, wholesale_price = LEAST(COALESCE(NULLIF($8::bigint, 0), wholesale_price), $7),
					     stock_quantity = COALESCE($9, stock_quantity),
					     warehouse_location = COALESCE(NULLIF($10, ''), warehouse_location),
					     warranty_months = COALESCE($11, warranty_months), updated_at = NOW(),
					     moderation_status = CASE WHEN $12::boolean AND seller_id <> platform_seller_id() AND name <> $3::text
					       THEN 'PENDING' ELSE moderation_status END
					 WHERE id = $1`,
					existingID, oem, name, brandID, catID, grade,
					row.RetailPrice, row.WholesalePrice, row.StockQuantity,
					strings.TrimSpace(row.WarehouseLocation), row.WarrantyMonths, sellerScope(ctx) != nil,
				); uErr != nil {
					fail("SAVE_FAILED", "could not save this row")
					continue
				}
			}
			result.Updated++
			result.UpdatedRows = append(result.UpdatedRows, row.Row)
			continue
		}

		if dryRun {
			result.Created++
			continue
		}
		if grade == "" {
			grade = "OEM"
		}
		wholesale, stock, warranty := row.WholesalePrice, 0, 12
		if wholesale == 0 {
			wholesale = row.RetailPrice
		}
		if row.StockQuantity != nil {
			stock = *row.StockQuantity
		}
		if row.WarrantyMonths != nil {
			warranty = *row.WarrantyMonths
		}
		// Two shops may sell the same name and SKU, but the public slug stays unique.
		productSlug := slugifyProduct(name, sku)
		var taken bool
		if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM products WHERE slug = $1)`, productSlug).Scan(&taken); err != nil {
			return nil, fmt.Errorf("check slug: %w", err)
		}
		if taken {
			productSlug += "-" + uuid.NewString()[:6]
		}
		if _, iErr := r.pool.Exec(
			ctx,
			`INSERT INTO products (
				id, oem_number, sku, name, slug, brand_id, category_id, grade,
				retail_price, wholesale_price, original_price, stock_quantity,
				warehouse_location, warranty_months, is_active, created_at, updated_at, seller_id, moderation_status
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7, $8,
				$9, $10, $11, $12,
				$13, $14, true, NOW(), NOW(), COALESCE($15, platform_seller_id()),
				CASE WHEN $15::uuid IS NULL OR $15::uuid = platform_seller_id() THEN 'APPROVED' ELSE 'PENDING' END
			)`,
			uuid.New(), oem, sku, name, productSlug, brandID, catID, grade,
			row.RetailPrice, wholesale, row.RetailPrice, stock,
			strings.TrimSpace(row.WarehouseLocation), warranty, sellerScope(ctx),
		); iErr != nil {
			fail("SAVE_FAILED", "could not save this row")
			continue
		}
		result.Created++
	}
	return result, nil
}

var errAmbiguousSKU = errors.New("several shops use this sku, edit it from the shop account")

// findImportTarget matches inside one shop; admin prefers the platform row, else the only shop using the SKU.
func (r *pgRepo) findImportTarget(ctx context.Context, sku string, shop *uuid.UUID) (uuid.UUID, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, seller_id = platform_seller_id() FROM products
		WHERE sku = $1 AND ($2::uuid IS NULL OR seller_id = $2)
		ORDER BY 2 DESC LIMIT 2`, sku, shop)
	if err != nil {
		return uuid.Nil, err
	}
	defer rows.Close()
	var id uuid.UUID
	var platform bool
	matches := 0
	for rows.Next() {
		var next uuid.UUID
		var isPlatform bool
		if err := rows.Scan(&next, &isPlatform); err != nil {
			return uuid.Nil, err
		}
		if matches++; matches == 1 {
			id, platform = next, isPlatform
		}
	}
	switch {
	case rows.Err() != nil:
		return uuid.Nil, rows.Err()
	case matches == 0:
		return uuid.Nil, pgx.ErrNoRows
	case matches > 1 && !platform:
		return uuid.Nil, errAmbiguousSKU
	}
	return id, nil
}

func slugifyProduct(name, sku string) string {
	if out := slug.Make(name + " " + sku); out != "" {
		return out
	}
	return strings.ToLower(sku)
}
