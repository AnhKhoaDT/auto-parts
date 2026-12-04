package warranty

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository handles PostgreSQL operations for electronic warranties.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a warranty Repository backed by pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

const warrantySelectCols = `
	id, warranty_code, order_id, order_item_id, order_code, user_id, product_id,
	part_name, oem_number, brand_name, warranty_months,
	CASE
		WHEN status = 'ACTIVE' AND expires_at IS NOT NULL AND expires_at < NOW() THEN 'EXPIRED'
		ELSE status
	END AS status,
	vehicle_model, license_plate, vin, odometer_km, installed_garage,
	activated_at, expires_at, created_at, updated_at
`

func scanWarranty(scan func(dest ...any) error) (Warranty, error) {
	var w Warranty
	err := scan(
		&w.ID, &w.WarrantyCode, &w.OrderID, &w.OrderItemID, &w.OrderCode, &w.UserID, &w.ProductID,
		&w.PartName, &w.OEMNumber, &w.BrandName, &w.WarrantyMonths, &w.Status,
		&w.VehicleModel, &w.LicensePlate, &w.VIN, &w.OdometerKM, &w.InstalledGarage,
		&w.ActivatedAt, &w.ExpiresAt, &w.CreatedAt, &w.UpdatedAt,
	)
	return w, err
}

// CreateForOrder generates PENDING warranty records for every item in an order.
func (r *Repository) CreateForOrder(ctx context.Context, orderID uuid.UUID) error {
	query := `
		INSERT INTO warranties (
			warranty_code, order_id, order_item_id, order_code, user_id, product_id,
			part_name, oem_number, brand_name, warranty_months, status, created_at, updated_at
		)
		SELECT
			'KV-WAR-' || TO_CHAR(o.created_at, 'YYYY') || '-' || UPPER(SUBSTRING(REPLACE(oi.id::TEXT, '-', ''), 1, 6)),
			o.id,
			oi.id,
			o.order_code,
			o.user_id,
			oi.product_id,
			oi.product_name,
			COALESCE(oi.oem_number, ''),
			COALESCE(pt.brand_name, b.name, 'Phụ tùng Ô tô KV'),
			COALESCE(NULLIF(pt.warranty_months, 0), NULLIF(p.warranty_months, 0), 12),
			'PENDING',
			o.created_at,
			NOW()
		FROM order_items oi
		JOIN orders o ON o.id = oi.order_id
		LEFT JOIN products p ON p.id = oi.product_id
		LEFT JOIN brands b ON b.id = p.brand_id
		LEFT JOIN product_tiers pt ON pt.id = oi.tier_id
		WHERE o.id = $1
		ON CONFLICT (warranty_code) DO NOTHING
	`
	if _, err := r.pool.Exec(ctx, query, orderID); err != nil {
		return fmt.Errorf("create warranties for order: %w", err)
	}
	return nil
}

// Lookup finds warranty records matching either a warranty code or an order code.
func (r *Repository) Lookup(ctx context.Context, code string) ([]Warranty, error) {
	clean := strings.TrimPrefix(strings.TrimSpace(code), "#")
	if clean == "" {
		return []Warranty{}, nil
	}
	query := `
		SELECT ` + warrantySelectCols + `
		FROM warranties
		WHERE LOWER(warranty_code) = LOWER($1) OR LOWER(order_code) = LOWER($1)
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, clean)
	if err != nil {
		return nil, fmt.Errorf("lookup warranties: %w", err)
	}
	defer rows.Close()

	list := make([]Warranty, 0)
	for rows.Next() {
		w, err := scanWarranty(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan warranty: %w", err)
		}
		list = append(list, w)
	}
	return list, nil
}

// ListByUser returns all warranty records associated with the authenticated user's orders.
func (r *Repository) ListByUser(ctx context.Context, userID uuid.UUID) ([]Warranty, error) {
	query := `
		SELECT ` + warrantySelectCols + `
		FROM warranties
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("list user warranties: %w", err)
	}
	defer rows.Close()

	list := make([]Warranty, 0)
	for rows.Next() {
		w, err := scanWarranty(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan user warranty: %w", err)
		}
		list = append(list, w)
	}
	return list, nil
}

// Activate marks a PENDING warranty as ACTIVE and calculates its expiration timestamp.
func (r *Repository) Activate(ctx context.Context, code string, in ActivateInput) (*Warranty, error) {
	query := `
		UPDATE warranties
		SET status = 'ACTIVE',
		    vehicle_model = $2,
		    license_plate = $3,
		    vin = $4,
		    odometer_km = $5,
		    installed_garage = $6,
		    activated_at = NOW(),
		    expires_at = NOW() + make_interval(months => warranty_months),
		    updated_at = NOW()
		WHERE LOWER(warranty_code) = LOWER($1)
		  AND status = 'PENDING'
		RETURNING ` + warrantySelectCols
	w, err := scanWarranty(r.pool.QueryRow(
		ctx,
		query,
		strings.TrimSpace(code),
		strings.TrimSpace(in.VehicleModel),
		strings.ToUpper(strings.TrimSpace(in.LicensePlate)),
		strings.ToUpper(strings.TrimSpace(in.VIN)),
		strings.TrimSpace(in.OdometerKM),
		strings.TrimSpace(in.InstalledGarage),
	).Scan)
	if err != nil {
		return nil, fmt.Errorf("activate warranty: %w", err)
	}
	return &w, nil
}
