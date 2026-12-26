package seller

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// FeeSettings defines the platform-wide default seller fee configuration.
type FeeSettings struct {
	ID                    string     `json:"id"`
	FeeMode               string     `json:"fee_mode"`
	DefaultCommissionRate float64    `json:"default_commission_rate"`
	DefaultMonthlyFee     int64      `json:"default_monthly_fee"`
	FreeFrom              *time.Time `json:"free_from,omitempty"`
	FreeUntil             *time.Time `json:"free_until,omitempty"`
	FreeTrialDays         int        `json:"free_trial_days"`
	UpdatedAt             time.Time  `json:"updated_at"`
}

// UpdateFeeSettingsInput defines admin payload for global seller fee settings.
type UpdateFeeSettingsInput struct {
	FeeMode               string     `json:"fee_mode"`
	DefaultCommissionRate float64    `json:"default_commission_rate"`
	DefaultMonthlyFee     int64      `json:"default_monthly_fee"`
	FreeFrom              *time.Time `json:"free_from,omitempty"`
	FreeUntil             *time.Time `json:"free_until,omitempty"`
	FreeTrialDays         int        `json:"free_trial_days"`
}

// SellerDetail includes full seller profile plus basic marketplace stats.
type SellerDetail struct {
	Seller
	FeeMode         string     `json:"fee_mode"`
	MonthlyFee      int64      `json:"monthly_fee"`
	FreeUntil       *time.Time `json:"free_until,omitempty"`
	ProductCount    int        `json:"product_count"`
	OrderCount      int        `json:"order_count"`
	TotalRevenue    int64      `json:"total_revenue"`
	TotalCommission int64      `json:"total_commission"`
}

// AdminUpdateSellerInput allows admins to edit merchant profile and fee override fields.
type AdminUpdateSellerInput struct {
	ShopName          string     `json:"shop_name"`
	Phone             string     `json:"phone"`
	Address           string     `json:"address"`
	Province          string     `json:"province"`
	Description       string     `json:"description"`
	BankCode          string     `json:"bank_code"`
	BankName          string     `json:"bank_name"`
	BankAccountNumber string     `json:"bank_account_number"`
	BankAccountName   string     `json:"bank_account_name"`
	SupportsCOD       bool       `json:"supports_cod"`
	FeeMode           string     `json:"fee_mode"`
	CommissionRate    float64    `json:"commission_rate"`
	MonthlyFee        int64      `json:"monthly_fee"`
	FreeUntil         *time.Time `json:"free_until,omitempty"`
}

var (
	ErrCannotDeletePlatform = errors.New("cannot delete platform-owned shop")
	ErrSellerHasOrders      = errors.New("seller has existing orders and cannot be deleted")
	ErrSellerHasProducts    = errors.New("seller still has products and cannot be deleted")
)

func validateFeeSettings(in *UpdateFeeSettingsInput) error {
	in.FeeMode = strings.ToUpper(strings.TrimSpace(in.FeeMode))
	if in.FeeMode != "PERCENT" && in.FeeMode != "MONTHLY_FIXED" && in.FeeMode != "FREE" {
		return fmt.Errorf("%w: fee_mode must be PERCENT, MONTHLY_FIXED, or FREE", ErrInvalidInput)
	}
	if in.DefaultCommissionRate < 0 || in.DefaultCommissionRate > 50 {
		return fmt.Errorf("%w: default_commission_rate must be 0-50", ErrInvalidInput)
	}
	if in.DefaultMonthlyFee < 0 {
		return fmt.Errorf("%w: default_monthly_fee cannot be negative", ErrInvalidInput)
	}
	if in.FreeTrialDays < 0 || in.FreeTrialDays > 3650 {
		return fmt.Errorf("%w: free_trial_days must be 0-3650", ErrInvalidInput)
	}
	if in.FreeFrom != nil && in.FreeUntil != nil && in.FreeUntil.Before(*in.FreeFrom) {
		return fmt.Errorf("%w: free_until must be after free_from", ErrInvalidInput)
	}
	return nil
}

// GetFeeSettings reads the singleton platform_fee_settings record.
func (r *Repository) GetFeeSettings(ctx context.Context) (*FeeSettings, error) {
	var fs FeeSettings
	err := r.pool.QueryRow(ctx, `
		SELECT id, fee_mode, default_commission_rate, default_monthly_fee, free_from, free_until, free_trial_days, updated_at
		FROM platform_fee_settings WHERE id = 'default'
	`).Scan(&fs.ID, &fs.FeeMode, &fs.DefaultCommissionRate, &fs.DefaultMonthlyFee, &fs.FreeFrom, &fs.FreeUntil, &fs.FreeTrialDays, &fs.UpdatedAt)
	if err != nil {
		return nil, fmt.Errorf("get fee settings: %w", err)
	}
	return &fs, nil
}

// UpdateFeeSettings persists updated global fee configuration.
func (r *Repository) UpdateFeeSettings(ctx context.Context, in UpdateFeeSettingsInput) (*FeeSettings, error) {
	var fs FeeSettings
	err := r.pool.QueryRow(ctx, `
		UPDATE platform_fee_settings
		SET fee_mode = $1, default_commission_rate = $2, default_monthly_fee = $3,
		    free_from = $4, free_until = $5, free_trial_days = $6, updated_at = NOW()
		WHERE id = 'default'
		RETURNING id, fee_mode, default_commission_rate, default_monthly_fee, free_from, free_until, free_trial_days, updated_at
	`, in.FeeMode, in.DefaultCommissionRate, in.DefaultMonthlyFee, in.FreeFrom, in.FreeUntil, in.FreeTrialDays).Scan(
		&fs.ID, &fs.FeeMode, &fs.DefaultCommissionRate, &fs.DefaultMonthlyFee, &fs.FreeFrom, &fs.FreeUntil, &fs.FreeTrialDays, &fs.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update fee settings: %w", err)
	}
	return &fs, nil
}

// GetSellerDetail returns seller metadata, fee overrides, and order/product metrics.
func (r *Repository) GetSellerDetail(ctx context.Context, sellerID uuid.UUID) (*SellerDetail, error) {
	var d SellerDetail
	err := r.pool.QueryRow(ctx, `
		SELECT s.id, s.user_id, s.code, s.shop_name, s.slug, s.phone, s.address, s.province,
			s.logo_url, s.description, s.bank_code, s.bank_name, s.bank_account_number,
			s.bank_account_name, s.supports_cod, s.approval_status, s.is_platform_owned,
			s.commission_rate, s.created_at, s.updated_at,
			s.fee_mode, s.monthly_fee, s.free_until,
			(SELECT COUNT(*) FROM products p WHERE p.seller_id = s.id),
			(SELECT COUNT(*) FROM orders o WHERE o.seller_id = s.id),
			(SELECT COALESCE(SUM(o.total_amount + o.platform_subsidy), 0) FROM orders o WHERE o.seller_id = s.id AND o.status = 'HOAN_THANH'),
			(SELECT COALESCE(SUM(o.commission_amount), 0) FROM orders o WHERE o.seller_id = s.id AND o.status = 'HOAN_THANH')
		FROM sellers s WHERE s.id = $1
	`, sellerID).Scan(
		&d.ID, &d.UserID, &d.Code, &d.ShopName, &d.Slug, &d.Phone, &d.Address, &d.Province,
		&d.LogoURL, &d.Description, &d.BankCode, &d.BankName, &d.BankAccountNumber,
		&d.BankAccountName, &d.SupportsCOD, &d.ApprovalStatus, &d.IsPlatformOwned,
		&d.CommissionRate, &d.CreatedAt, &d.UpdatedAt,
		&d.FeeMode, &d.MonthlyFee, &d.FreeUntil,
		&d.ProductCount, &d.OrderCount, &d.TotalRevenue, &d.TotalCommission,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("get seller detail: %w", err)
	}
	return &d, nil
}

// AdminUpdateSeller updates seller profile and fee overrides.
func (r *Repository) AdminUpdateSeller(ctx context.Context, sellerID uuid.UUID, in AdminUpdateSellerInput) (*SellerDetail, error) {
	feeMode := strings.ToUpper(strings.TrimSpace(in.FeeMode))
	if feeMode == "" {
		feeMode = "DEFAULT"
	}
	if feeMode != "DEFAULT" && feeMode != "PERCENT" && feeMode != "MONTHLY_FIXED" && feeMode != "FREE" {
		return nil, fmt.Errorf("%w: invalid fee_mode", ErrInvalidInput)
	}
	if in.CommissionRate < 0 || in.CommissionRate > 50 {
		return nil, fmt.Errorf("%w: commission_rate must be 0-50", ErrInvalidInput)
	}
	if in.MonthlyFee < 0 {
		return nil, fmt.Errorf("%w: monthly_fee cannot be negative", ErrInvalidInput)
	}

	tag, err := r.pool.Exec(ctx, `
		UPDATE sellers
		SET shop_name = $2, phone = $3, address = $4, province = $5, description = $6,
		    bank_code = $7, bank_name = $8, bank_account_number = $9, bank_account_name = $10,
		    supports_cod = $11, fee_mode = $12, commission_rate = $13, monthly_fee = $14,
		    free_until = $15, updated_at = NOW()
		WHERE id = $1
	`, sellerID, strings.TrimSpace(in.ShopName), strings.TrimSpace(in.Phone),
		strings.TrimSpace(in.Address), strings.TrimSpace(in.Province), strings.TrimSpace(in.Description),
		strings.ToUpper(strings.TrimSpace(in.BankCode)), strings.TrimSpace(in.BankName),
		strings.TrimSpace(in.BankAccountNumber), strings.TrimSpace(in.BankAccountName),
		in.SupportsCOD, feeMode, in.CommissionRate, in.MonthlyFee, in.FreeUntil,
	)
	if err != nil {
		return nil, fmt.Errorf("admin update seller: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrNotFound
	}
	return r.GetSellerDetail(ctx, sellerID)
}

// DeleteSeller removes a non-platform seller without orders and reverts its user role to CUSTOMER.
func (r *Repository) DeleteSeller(ctx context.Context, sellerID uuid.UUID) (*Seller, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin delete seller tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var s Seller
	err = tx.QueryRow(ctx, `
		SELECT id, user_id, code, shop_name, is_platform_owned FROM sellers WHERE id = $1 FOR UPDATE
	`, sellerID).Scan(&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.IsPlatformOwned)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("lock seller for delete: %w", err)
	}
	if s.IsPlatformOwned {
		return nil, ErrCannotDeletePlatform
	}

	var orderCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM orders WHERE seller_id = $1`, sellerID).Scan(&orderCount); err != nil {
		return nil, fmt.Errorf("count seller orders: %w", err)
	}
	if orderCount > 0 {
		return nil, ErrSellerHasOrders
	}
	var productCount int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM products WHERE seller_id = $1`, sellerID).Scan(&productCount); err != nil {
		return nil, fmt.Errorf("count seller products: %w", err)
	}
	if productCount > 0 {
		return nil, ErrSellerHasProducts
	}

	if _, err := tx.Exec(ctx, `DELETE FROM sellers WHERE id = $1`, sellerID); err != nil {
		return nil, fmt.Errorf("delete seller: %w", err)
	}
	if s.UserID != nil {
		if _, err := tx.Exec(ctx, `UPDATE users SET role = 'CUSTOMER', updated_at = NOW() WHERE id = $1 AND role = 'SELLER'`, *s.UserID); err != nil {
			return nil, fmt.Errorf("revert user role: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit delete seller: %w", err)
	}
	return &s, nil
}
