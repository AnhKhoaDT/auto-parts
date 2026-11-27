package catalog

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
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
			p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
			p.stock_quantity, p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		LEFT JOIN product_vehicle_compatibilities pvc ON p.id = pvc.product_id
		LEFT JOIN vehicles v ON pvc.vehicle_id = v.id
		WHERE p.is_active = TRUE
		  AND ($1::uuid IS NULL OR pvc.vehicle_id = $1)
		  AND ($2::text IS NULL OR c.slug = $2)
		  AND ($3::text IS NULL OR b.slug = $3)
		  AND ($4::text IS NULL OR p.name ILIKE '%' || $4 || '%' OR p.oem_number ILIKE '%' || $4 || '%' OR p.sku ILIKE '%' || $4 || '%')
		  AND ($7::text IS NULL OR LOWER(v.make) = LOWER($7))
		  AND ($8::text IS NULL OR LOWER(v.model) = LOWER($8))
		GROUP BY p.id, b.name, c.name
		ORDER BY p.created_at DESC
		LIMIT $5 OFFSET $6
	`

	rows, err := r.pool.Query(ctx, query, f.VehicleID, f.CategorySlug, f.BrandSlug, f.Search, limit, offset, f.Make, f.Model)
	if err != nil {
		return nil, fmt.Errorf("list products: %w", err)
	}
	defer rows.Close()

	var products []Product
	for rows.Next() {
		var p Product
		if err := rows.Scan(
			&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
			&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
			&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, p)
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
			  AND ($2 = '' OR (
				($2 = 'OUT' AND p.stock_quantity <= 0) OR
				($2 = 'LOW' AND p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_threshold) OR
				($2 = 'NORMAL' AND p.stock_quantity > p.min_stock_threshold)
			  ))
			  AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.oem_number ILIKE '%' || $3 || '%' OR p.sku ILIKE '%' || $3 || '%' OR p.warehouse_location ILIKE '%' || $3 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, f.CategoryID, f.StockStatus, f.Search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count admin products: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT 
				p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
				p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
				p.stock_quantity, p.min_stock_threshold, p.warehouse_location,
				p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
				p.created_at, p.updated_at
			FROM products p
			JOIN brands b ON p.brand_id = b.id
			JOIN categories c ON p.category_id = c.id
			WHERE ($1::uuid IS NULL OR p.category_id = $1)
			  AND ($2 = '' OR (
				($2 = 'OUT' AND p.stock_quantity <= 0) OR
				($2 = 'LOW' AND p.stock_quantity > 0 AND p.stock_quantity <= p.min_stock_threshold) OR
				($2 = 'NORMAL' AND p.stock_quantity > p.min_stock_threshold)
			  ))
			  AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.oem_number ILIKE '%' || $3 || '%' OR p.sku ILIKE '%' || $3 || '%' OR p.warehouse_location ILIKE '%' || $3 || '%')
			ORDER BY p.updated_at DESC
			LIMIT $4 OFFSET $5
		`
		rows, err := r.pool.Query(ctx, dataQuery, f.CategoryID, f.StockStatus, f.Search, f.Limit, offset)
		if err != nil {
			listErr = fmt.Errorf("query admin products: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var p Product
			if err := rows.Scan(
				&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
				&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
				&p.StockQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
				&p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
				&p.CreatedAt, &p.UpdatedAt,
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
	if in.MinStockThreshold <= 0 {
		in.MinStockThreshold = 10
	}
	if in.WarehouseLocation == "" {
		in.WarehouseLocation = "HCM-A1-K01"
	}
	if in.WarrantyMonths <= 0 {
		in.WarrantyMonths = 12
	}
	slug := strings.TrimSpace(in.Slug)
	if slug == "" {
		slug = strings.ToLower(strings.ReplaceAll(strings.TrimSpace(in.SKU), " ", "-")) + "-" + uuid.New().String()[:6]
	}

	query := `
		INSERT INTO products (
			oem_number, sku, name, slug, brand_id, category_id, grade,
			retail_price, wholesale_price, stock_quantity, min_stock_threshold,
			warehouse_location, warranty_months, image_url, video_url, description
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
		RETURNING id
	`
	var id uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		in.OEMNumber, in.SKU, in.Name, slug, in.BrandID, in.CategoryID, in.Grade,
		in.RetailPrice, in.WholesalePrice, in.StockQuantity, in.MinStockThreshold,
		in.WarehouseLocation, in.WarrantyMonths, in.ImageURL, in.VideoURL, in.Description,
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
			stock_quantity = COALESCE($10, stock_quantity),
			min_stock_threshold = COALESCE($11, min_stock_threshold),
			warehouse_location = COALESCE($12, warehouse_location),
			warranty_months = COALESCE($13, warranty_months),
			image_url = COALESCE($14, image_url),
			video_url = COALESCE($15, video_url),
			description = COALESCE($16, description),
			is_active = COALESCE($17, is_active),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id
	`
	var updatedID uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		id, in.OEMNumber, in.SKU, in.Name, in.BrandID, in.CategoryID, in.Grade,
		in.RetailPrice, in.WholesalePrice, in.StockQuantity, in.MinStockThreshold,
		in.WarehouseLocation, in.WarrantyMonths, in.ImageURL, in.VideoURL, in.Description, in.IsActive,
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
	var updatedID uuid.UUID
	err := r.pool.QueryRow(ctx, query, id, in.StockQuantity, in.Delta, in.WarehouseLocation, in.MinStockThreshold).Scan(&updatedID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrProductNotFound
		}
		return nil, fmt.Errorf("adjust product stock: %w", err)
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
			p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
			p.stock_quantity, p.min_stock_threshold, p.warehouse_location,
			p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		WHERE p.id = $1
	`
	var p Product
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.StockQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
		&p.WarrantyMonths, &p.ImageURL, &p.VideoURL, &p.Description, &p.IsActive,
		&p.CreatedAt, &p.UpdatedAt,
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
			WHERE ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.oem_number ILIKE '%' || $1 || '%' OR p.sku ILIKE '%' || $1 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count fitment products: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT 
				p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
				p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
				p.stock_quantity, p.min_stock_threshold, p.warehouse_location,
				p.warranty_months, p.image_url, p.video_url, p.description, p.is_active,
				p.created_at, p.updated_at
			FROM products p
			JOIN brands b ON p.brand_id = b.id
			JOIN categories c ON p.category_id = c.id
			WHERE ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.oem_number ILIKE '%' || $1 || '%' OR p.sku ILIKE '%' || $1 || '%')
			ORDER BY p.updated_at DESC
			LIMIT $2 OFFSET $3
		`
		rows, err := r.pool.Query(ctx, dataQuery, search, limit, offset)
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
				&p.StockQuantity, &p.MinStockThreshold, &p.WarehouseLocation,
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
			p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
			p.stock_quantity, p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		WHERE p.id = $1 AND p.is_active = TRUE
	`
	var p Product
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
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
			p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
			p.stock_quantity, p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at, b.country AS brand_country
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		WHERE p.slug = $1 AND p.is_active = TRUE
	`
	var detail ProductDetail
	var p Product
	err := r.pool.QueryRow(ctx, productQuery, slug).Scan(
		&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
		&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
		&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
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

	return &detail, nil
}

// ListRelatedProducts returns other parts in the same category, excluding current product.
func (r *pgRepo) ListRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID, limit int) ([]Product, error) {
	if limit <= 0 {
		limit = 4
	}
	query := `
		SELECT 
			p.id, p.oem_number, p.sku, p.name, p.slug, p.brand_id, b.name AS brand_name,
			p.category_id, c.name AS category_name, p.grade, p.retail_price, p.wholesale_price,
			p.stock_quantity, p.warranty_months, p.image_url, p.description, p.is_active,
			p.created_at, p.updated_at
		FROM products p
		JOIN brands b ON p.brand_id = b.id
		JOIN categories c ON p.category_id = c.id
		WHERE p.category_id = $1 AND p.id != $2 AND p.is_active = TRUE
		ORDER BY p.created_at DESC
		LIMIT $3
	`
	rows, err := r.pool.Query(ctx, query, categoryID, excludeID, limit)
	if err != nil {
		return nil, fmt.Errorf("list related products: %w", err)
	}
	defer rows.Close()

	var products []Product
	for rows.Next() {
		var p Product
		if err := rows.Scan(
			&p.ID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug, &p.BrandID, &p.BrandName,
			&p.CategoryID, &p.CategoryName, &p.Grade, &p.RetailPrice, &p.WholesalePrice,
			&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description, &p.IsActive,
			&p.CreatedAt, &p.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan related product: %w", err)
		}
		products = append(products, p)
	}
	return products, nil
}
