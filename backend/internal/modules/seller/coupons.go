package seller

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// SellerCoupon represents a private voucher owned by a single seller.
type SellerCoupon struct {
	ID             uuid.UUID  `json:"id"`
	SellerID       uuid.UUID  `json:"seller_id"`
	Code           string     `json:"code"`
	Description    string     `json:"description"`
	DiscountType   string     `json:"discount_type"`
	DiscountValue  int64      `json:"discount_value"`
	MaxDiscount    int64      `json:"max_discount"`
	MinOrderAmount int64      `json:"min_order_amount"`
	UsageLimit     int        `json:"usage_limit"`
	UsedCount      int        `json:"used_count"`
	ExpiresAt      *time.Time `json:"expires_at,omitempty"`
	IsActive       bool       `json:"is_active"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

// UpsertSellerCouponInput defines payload for creating or updating a shop voucher.
type UpsertSellerCouponInput struct {
	Code           string     `json:"code"`
	Description    string     `json:"description"`
	DiscountType   string     `json:"discount_type"`
	DiscountValue  int64      `json:"discount_value"`
	MaxDiscount    int64      `json:"max_discount"`
	MinOrderAmount int64      `json:"min_order_amount"`
	UsageLimit     int        `json:"usage_limit"`
	ExpiresAt      *time.Time `json:"expires_at,omitempty"`
	IsActive       *bool      `json:"is_active"`
}

func validateCouponInput(in *UpsertSellerCouponInput) error {
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	in.Description = strings.TrimSpace(in.Description)
	in.DiscountType = strings.ToUpper(strings.TrimSpace(in.DiscountType))
	if len(in.Code) < 3 || len(in.Code) > 32 {
		return fmt.Errorf("%w: code must be 3-32 characters", ErrInvalidInput)
	}
	if in.DiscountType != "PERCENT" && in.DiscountType != "FIXED" {
		return fmt.Errorf("%w: discount_type must be PERCENT or FIXED", ErrInvalidInput)
	}
	if in.DiscountValue <= 0 {
		return fmt.Errorf("%w: discount_value must be positive", ErrInvalidInput)
	}
	if in.DiscountType == "PERCENT" && in.DiscountValue > 90 {
		return fmt.Errorf("%w: percent discount cannot exceed 90", ErrInvalidInput)
	}
	if in.MaxDiscount < 0 || in.MinOrderAmount < 0 || in.UsageLimit < 0 {
		return fmt.Errorf("%w: numeric limits cannot be negative", ErrInvalidInput)
	}
	return nil
}

// ListSellerCoupons returns vouchers owned exclusively by sellerID.
func (r *Repository) ListSellerCoupons(ctx context.Context, sellerID uuid.UUID) ([]SellerCoupon, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, seller_id, code, description, discount_type, discount_value,
			max_discount, min_order_amount, usage_limit, used_count, expires_at,
			is_active, created_at, updated_at
		FROM coupons
		WHERE seller_id = $1
		ORDER BY created_at DESC
	`, sellerID)
	if err != nil {
		return nil, fmt.Errorf("list seller coupons: %w", err)
	}
	defer rows.Close()

	out := make([]SellerCoupon, 0)
	for rows.Next() {
		var c SellerCoupon
		if err := rows.Scan(
			&c.ID, &c.SellerID, &c.Code, &c.Description, &c.DiscountType,
			&c.DiscountValue, &c.MaxDiscount, &c.MinOrderAmount, &c.UsageLimit,
			&c.UsedCount, &c.ExpiresAt, &c.IsActive, &c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan seller coupon: %w", err)
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seller coupons: %w", err)
	}
	return out, nil
}

// CreateSellerCoupon inserts a voucher locked to sellerID.
func (r *Repository) CreateSellerCoupon(ctx context.Context, sellerID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}
	// A platform code always wins at checkout, so a shop copy would never apply.
	var taken bool
	if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM coupons WHERE seller_id IS NULL AND UPPER(code) = $1)`, in.Code).Scan(&taken); err != nil {
		return nil, fmt.Errorf("check platform code: %w", err)
	}
	if taken {
		return nil, ErrDuplicateCoupon
	}
	var c SellerCoupon
	err := r.pool.QueryRow(ctx, `
		INSERT INTO coupons (
			seller_id, code, description, discount_type, discount_value,
			max_discount, min_order_amount, usage_limit, expires_at, is_active
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, seller_id, code, description, discount_type, discount_value,
			max_discount, min_order_amount, usage_limit, used_count, expires_at,
			is_active, created_at, updated_at
	`, sellerID, in.Code, in.Description, in.DiscountType, in.DiscountValue,
		in.MaxDiscount, in.MinOrderAmount, in.UsageLimit, in.ExpiresAt, isActive,
	).Scan(
		&c.ID, &c.SellerID, &c.Code, &c.Description, &c.DiscountType,
		&c.DiscountValue, &c.MaxDiscount, &c.MinOrderAmount, &c.UsageLimit,
		&c.UsedCount, &c.ExpiresAt, &c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateCoupon
		}
		return nil, fmt.Errorf("insert seller coupon: %w", err)
	}
	return &c, nil
}

// UpdateSellerCoupon updates a voucher strictly scoped by seller_id.
func (r *Repository) UpdateSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}
	var c SellerCoupon
	err := r.pool.QueryRow(ctx, `
		UPDATE coupons
		SET code = $3, description = $4, discount_type = $5, discount_value = $6,
			max_discount = $7, min_order_amount = $8, usage_limit = $9,
			expires_at = $10, is_active = $11, updated_at = NOW()
		WHERE id = $1 AND seller_id = $2
		RETURNING id, seller_id, code, description, discount_type, discount_value,
			max_discount, min_order_amount, usage_limit, used_count, expires_at,
			is_active, created_at, updated_at
	`, couponID, sellerID, in.Code, in.Description, in.DiscountType, in.DiscountValue,
		in.MaxDiscount, in.MinOrderAmount, in.UsageLimit, in.ExpiresAt, isActive,
	).Scan(
		&c.ID, &c.SellerID, &c.Code, &c.Description, &c.DiscountType,
		&c.DiscountValue, &c.MaxDiscount, &c.MinOrderAmount, &c.UsageLimit,
		&c.UsedCount, &c.ExpiresAt, &c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrDuplicateCoupon
		}
		return nil, fmt.Errorf("update seller coupon: %w", err)
	}
	return &c, nil
}

// DeleteSellerCoupon removes a voucher strictly scoped by seller_id.
func (r *Repository) DeleteSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM coupons WHERE id = $1 AND seller_id = $2`, couponID, sellerID)
	if err != nil {
		return fmt.Errorf("delete seller coupon: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// UpdateCommissionRate updates a seller's platform commission rate (0-50%).
func (r *Repository) UpdateCommissionRate(ctx context.Context, sellerID uuid.UUID, rate float64) (*Seller, error) {
	var s Seller
	err := r.pool.QueryRow(ctx, `
		UPDATE sellers SET commission_rate = $2, fee_mode = 'PERCENT', updated_at = NOW()
		WHERE id = $1
		RETURNING id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			commission_rate, created_at, updated_at
	`, sellerID, rate).Scan(
		&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
		&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
		&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
		&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("update commission rate: %w", err)
	}
	return &s, nil
}
