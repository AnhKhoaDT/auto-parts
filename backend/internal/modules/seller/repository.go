package seller

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"autoparts-backend/internal/platform/slug"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository handles PostgreSQL operations scoped strictly by seller_id.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a seller Repository.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// Apply creates a new PENDING seller application for userID.
func (r *Repository) Apply(ctx context.Context, userID uuid.UUID, in ApplySellerInput) (*Seller, error) {
	var existing uuid.UUID
	err := r.pool.QueryRow(ctx, `SELECT id FROM sellers WHERE user_id = $1`, userID).Scan(&existing)
	if err == nil {
		return nil, ErrAlreadyApplied
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("check existing seller: %w", err)
	}

	id := uuid.New()
	code := "SH-" + strings.ToUpper(id.String()[:8])
	shopSlug := slug.Make(in.ShopName) + "-" + strings.ToLower(id.String()[:6])
	supportsCOD := true
	if in.SupportsCOD != nil {
		supportsCOD = *in.SupportsCOD
	}

	var s Seller
	err = r.pool.QueryRow(ctx, `
		INSERT INTO sellers (
			id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8,
			$9, $10, $11, $12, $13,
			$14, $15, $16, FALSE
		)
		RETURNING id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			commission_rate, created_at, updated_at
	`, id, userID, code, in.ShopName, shopSlug, in.Phone, in.Address, in.Province,
		in.LogoURL, in.Description, in.BankCode, in.BankName, in.BankAccountNumber,
		in.BankAccountName, supportsCOD, StatusPending,
	).Scan(
		&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
		&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
		&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
		&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrAlreadyApplied
		}
		return nil, fmt.Errorf("insert seller: %w", err)
	}
	return &s, nil
}

// GetByUserID fetches the seller profile owned by userID.
func (r *Repository) GetByUserID(ctx context.Context, userID uuid.UUID) (*Seller, error) {
	var s Seller
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			commission_rate, created_at, updated_at
		FROM sellers WHERE user_id = $1
	`, userID).Scan(
		&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
		&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
		&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
		&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("get seller by user: %w", err)
	}
	return &s, nil
}

// LookupApprovedSellerID returns the approved seller ID for userID.
func (r *Repository) LookupApprovedSellerID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	var id uuid.UUID
	err := r.pool.QueryRow(ctx, `
		SELECT id FROM sellers WHERE user_id = $1 AND approval_status = 'APPROVED'
	`, userID).Scan(&id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, ErrForbidden
		}
		return uuid.Nil, fmt.Errorf("lookup approved seller: %w", err)
	}
	return id, nil
}

// GetPublicBySlug returns public metadata and active products for an approved shop.
func (r *Repository) GetPublicBySlug(ctx context.Context, shopSlug string) (*PublicShopResponse, error) {
	var ps PublicSeller
	err := r.pool.QueryRow(ctx, `
		SELECT id, code, shop_name, slug, province, logo_url, description,
			supports_cod, is_platform_owned, created_at
		FROM sellers WHERE slug = $1 AND approval_status = 'APPROVED'
	`, shopSlug).Scan(
		&ps.ID, &ps.Code, &ps.ShopName, &ps.Slug, &ps.Province, &ps.LogoURL,
		&ps.Description, &ps.SupportsCOD, &ps.IsPlatformOwned, &ps.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("get public seller: %w", err)
	}

	products, err := r.listProductsScoped(ctx, ps.ID, true)
	if err != nil {
		return nil, err
	}
	return &PublicShopResponse{Seller: ps, Products: products}, nil
}

// ListAdmin returns sellers optionally filtered by approval status.
func (r *Repository) ListAdmin(ctx context.Context, status string) ([]Seller, error) {
	status = strings.ToUpper(strings.TrimSpace(status))
	var rows pgx.Rows
	var err error
	if status != "" {
		rows, err = r.pool.Query(ctx, `
			SELECT id, user_id, code, shop_name, slug, phone, address, province,
				logo_url, description, bank_code, bank_name, bank_account_number,
				bank_account_name, supports_cod, approval_status, is_platform_owned,
				commission_rate, created_at, updated_at
			FROM sellers WHERE approval_status = $1 ORDER BY created_at DESC
		`, status)
	} else {
		rows, err = r.pool.Query(ctx, `
			SELECT id, user_id, code, shop_name, slug, phone, address, province,
				logo_url, description, bank_code, bank_name, bank_account_number,
				bank_account_name, supports_cod, approval_status, is_platform_owned,
				commission_rate, created_at, updated_at
			FROM sellers ORDER BY created_at DESC
		`)
	}
	if err != nil {
		return nil, fmt.Errorf("list admin sellers: %w", err)
	}
	defer rows.Close()

	out := make([]Seller, 0)
	for rows.Next() {
		var s Seller
		if err := rows.Scan(
			&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
			&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
			&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
			&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan seller: %w", err)
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate sellers: %w", err)
	}
	return out, nil
}

// UpdateStatus updates seller approval_status and promotes user role to SELLER when approved.
func (r *Repository) UpdateStatus(ctx context.Context, sellerID uuid.UUID, newStatus string) (*Seller, string, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, "", fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var s Seller
	err = tx.QueryRow(ctx, `
		UPDATE sellers SET approval_status = $2, updated_at = NOW()
		WHERE id = $1
		RETURNING id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			commission_rate, created_at, updated_at
	`, sellerID, newStatus).Scan(
		&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
		&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
		&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
		&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, "", ErrNotFound
		}
		return nil, "", fmt.Errorf("update seller status: %w", err)
	}

	var ownerEmail string
	if s.UserID != nil {
		if newStatus == StatusApproved {
			if _, err := tx.Exec(ctx, `UPDATE users SET role = 'SELLER', updated_at = NOW() WHERE id = $1 AND role NOT IN ('ADMIN', 'GARAGE')`, *s.UserID); err != nil {
				return nil, "", fmt.Errorf("promote user role: %w", err)
			}
		}
		if err := tx.QueryRow(ctx, `SELECT email FROM users WHERE id = $1`, *s.UserID).Scan(&ownerEmail); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, "", fmt.Errorf("fetch seller owner email: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, "", fmt.Errorf("commit seller status: %w", err)
	}
	return &s, ownerEmail, nil
}

// ListSellerProducts returns all products strictly owned by sellerID.
func (r *Repository) ListSellerProducts(ctx context.Context, sellerID uuid.UUID) ([]SellerProduct, error) {
	return r.listProductsScoped(ctx, sellerID, false)
}

func (r *Repository) listProductsScoped(ctx context.Context, sellerID uuid.UUID, activeOnly bool) ([]SellerProduct, error) {
	query := `
		SELECT id, seller_id, oem_number, sku, name, slug, brand_id, category_id,
			grade, retail_price, stock_quantity, warranty_months,
			COALESCE(image_url, ''), COALESCE(description, ''), is_active, created_at, updated_at,
			st.sold_count, st.rating_count, st.rating_avg
		FROM products JOIN product_stats st ON st.product_id = products.id WHERE seller_id = $1`
	if activeOnly {
		query += ` AND is_active = TRUE`
	}
	query += ` ORDER BY created_at DESC`

	rows, err := r.pool.Query(ctx, query, sellerID)
	if err != nil {
		return nil, fmt.Errorf("list seller products: %w", err)
	}
	defer rows.Close()

	out := make([]SellerProduct, 0)
	for rows.Next() {
		var p SellerProduct
		if err := rows.Scan(
			&p.ID, &p.SellerID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug,
			&p.BrandID, &p.CategoryID, &p.Grade, &p.RetailPrice,
			&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description,
			&p.IsActive, &p.CreatedAt, &p.UpdatedAt,
			&p.SoldCount, &p.RatingCount, &p.RatingAvg,
		); err != nil {
			return nil, fmt.Errorf("scan seller product: %w", err)
		}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seller products: %w", err)
	}
	return out, nil
}

// CreateSellerProduct inserts a product locked to sellerID with seller_declared compatibilities.
func (r *Repository) CreateSellerProduct(ctx context.Context, sellerID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	id := uuid.New()
	prodSlug := slug.Make(in.Name) + "-" + strings.ToLower(id.String()[:6])
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}

	var p SellerProduct
	err = tx.QueryRow(ctx, `
		INSERT INTO products (
			id, seller_id, oem_number, sku, name, slug, brand_id, category_id,
			grade, retail_price, wholesale_price, stock_quantity, warranty_months,
			image_url, description, is_active
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8,
			$9, $10, 0, $11, $12,
			$13, $14, $15
		)
		RETURNING id, seller_id, oem_number, sku, name, slug, brand_id, category_id,
			grade, retail_price, stock_quantity, warranty_months,
			COALESCE(image_url, ''), COALESCE(description, ''), is_active, created_at, updated_at
	`, id, sellerID, in.OEMNumber, in.SKU, in.Name, prodSlug, in.BrandID, in.CategoryID,
		in.Grade, in.RetailPrice, in.StockQuantity, in.WarrantyMonths,
		in.ImageURL, in.Description, isActive,
	).Scan(
		&p.ID, &p.SellerID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug,
		&p.BrandID, &p.CategoryID, &p.Grade, &p.RetailPrice,
		&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description,
		&p.IsActive, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert seller product: %w", err)
	}

	for _, rawVID := range in.VehicleIDs {
		vid, parseErr := uuid.Parse(strings.TrimSpace(rawVID))
		if parseErr != nil {
			continue
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO product_vehicle_compatibilities (product_id, vehicle_id, position, confidence)
			VALUES ($1, $2, 'FULL_VEHICLE', 'seller_declared')
			ON CONFLICT (product_id, vehicle_id) DO NOTHING
		`, id, vid); err != nil {
			return nil, fmt.Errorf("insert compatibility: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit seller product: %w", err)
	}
	return &p, nil
}

// UpdateSellerProduct updates a product strictly scoped by seller_id.
func (r *Repository) UpdateSellerProduct(ctx context.Context, sellerID, productID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}
	var p SellerProduct
	err := r.pool.QueryRow(ctx, `
		UPDATE products
		SET oem_number = $3, sku = $4, name = $5, brand_id = $6, category_id = $7,
			grade = $8, retail_price = $9, stock_quantity = $10, warranty_months = $11,
			image_url = $12, description = $13, is_active = $14, updated_at = NOW()
		WHERE id = $1 AND seller_id = $2
		RETURNING id, seller_id, oem_number, sku, name, slug, brand_id, category_id,
			grade, retail_price, stock_quantity, warranty_months,
			COALESCE(image_url, ''), COALESCE(description, ''), is_active, created_at, updated_at
	`, productID, sellerID, in.OEMNumber, in.SKU, in.Name, in.BrandID, in.CategoryID,
		in.Grade, in.RetailPrice, in.StockQuantity, in.WarrantyMonths,
		in.ImageURL, in.Description, isActive,
	).Scan(
		&p.ID, &p.SellerID, &p.OEMNumber, &p.SKU, &p.Name, &p.Slug,
		&p.BrandID, &p.CategoryID, &p.Grade, &p.RetailPrice,
		&p.StockQuantity, &p.WarrantyMonths, &p.ImageURL, &p.Description,
		&p.IsActive, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("update seller product: %w", err)
	}
	return &p, nil
}

// DeleteSellerProduct removes a product strictly scoped by seller_id.
func (r *Repository) DeleteSellerProduct(ctx context.Context, sellerID, productID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM products WHERE id = $1 AND seller_id = $2`, productID, sellerID)
	if err != nil {
		return fmt.Errorf("delete seller product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ListSellerOrders returns orders belonging exclusively to sellerID.
func (r *Repository) ListSellerOrders(ctx context.Context, sellerID uuid.UUID, status string) ([]SellerOrder, error) {
	status = strings.ToUpper(strings.TrimSpace(status))
	var rows pgx.Rows
	var err error
	if status != "" {
		rows, err = r.pool.Query(ctx, `
			SELECT id, order_code, seller_id, customer_name, phone, address,
				total_amount, shipping_fee, commission_amount, payment_method, status, created_at, updated_at
			FROM orders WHERE seller_id = $1 AND status = $2 ORDER BY created_at DESC
		`, sellerID, status)
	} else {
		rows, err = r.pool.Query(ctx, `
			SELECT id, order_code, seller_id, customer_name, phone, address,
				total_amount, shipping_fee, commission_amount, payment_method, status, created_at, updated_at
			FROM orders WHERE seller_id = $1 ORDER BY created_at DESC
		`, sellerID)
	}
	if err != nil {
		return nil, fmt.Errorf("list seller orders: %w", err)
	}
	defer rows.Close()

	out := make([]SellerOrder, 0)
	for rows.Next() {
		var o SellerOrder
		if err := rows.Scan(
			&o.ID, &o.OrderCode, &o.SellerID, &o.CustomerName, &o.Phone, &o.Address,
			&o.TotalAmount, &o.ShippingFee, &o.CommissionAmount, &o.PaymentMethod,
			&o.Status, &o.CreatedAt, &o.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan seller order: %w", err)
		}
		out = append(out, o)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seller orders: %w", err)
	}
	return out, nil
}

// GetSellerOrderByCode fetches a single order strictly scoped by seller_id.
func (r *Repository) GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	var o SellerOrder
	err := r.pool.QueryRow(ctx, `
		SELECT id, order_code, seller_id, customer_name, phone, address,
			total_amount, shipping_fee, commission_amount, payment_method, status, created_at, updated_at
		FROM orders WHERE order_code = $1 AND seller_id = $2
	`, code, sellerID).Scan(
		&o.ID, &o.OrderCode, &o.SellerID, &o.CustomerName, &o.Phone, &o.Address,
		&o.TotalAmount, &o.ShippingFee, &o.CommissionAmount, &o.PaymentMethod,
		&o.Status, &o.CreatedAt, &o.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("get seller order: %w", err)
	}
	return &o, nil
}

// UpdateSellerOrderStatus updates an order status after enforcing seller ownership and transition rules.
func (r *Repository) UpdateSellerOrderStatus(ctx context.Context, sellerID uuid.UUID, code, newStatus string) (*SellerOrder, error) {
	newStatus = strings.ToUpper(strings.TrimSpace(newStatus))
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var currentStatus string
	var orderID uuid.UUID
	err = tx.QueryRow(ctx, `
		SELECT id, status FROM orders WHERE order_code = $1 AND seller_id = $2 FOR UPDATE
	`, code, sellerID).Scan(&orderID, &currentStatus)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("lock seller order: %w", err)
	}
	if !isValidOrderStatusTransition(currentStatus, newStatus) {
		return nil, ErrInvalidStatus
	}

	var o SellerOrder
	err = tx.QueryRow(ctx, `
		UPDATE orders SET status = $3, updated_at = NOW()
		WHERE id = $1 AND seller_id = $2
		RETURNING id, order_code, seller_id, customer_name, phone, address,
			total_amount, shipping_fee, commission_amount, payment_method, status, created_at, updated_at
	`, orderID, sellerID, newStatus).Scan(
		&o.ID, &o.OrderCode, &o.SellerID, &o.CustomerName, &o.Phone, &o.Address,
		&o.TotalAmount, &o.ShippingFee, &o.CommissionAmount, &o.PaymentMethod,
		&o.Status, &o.CreatedAt, &o.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update seller order status: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO order_status_history (order_id, status, note, actor)
		VALUES ($1, $2, 'Seller updated order status', 'SELLER')
	`, orderID, newStatus); err != nil {
		return nil, fmt.Errorf("insert order status history: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit seller order status: %w", err)
	}
	return &o, nil
}
