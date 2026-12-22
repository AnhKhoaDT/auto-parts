package order

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	// ErrInvalidCouponInput marks coupon admin input that failed validation.
	ErrInvalidCouponInput = errors.New("invalid coupon")
	// ErrDuplicateCoupon marks a coupon code that already exists.
	ErrDuplicateCoupon = errors.New("coupon code already exists")
	// ErrCouponNotFound marks a coupon id that does not exist.
	ErrCouponNotFound = errors.New("coupon not found")
)

var couponCodePattern = regexp.MustCompile(`^[A-Z0-9_-]{3,32}$`)

func invalidCoupon(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidCouponInput, fmt.Sprintf(format, args...))
}

func normalizeCouponInput(in *UpsertCouponInput) error {
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	in.Description = strings.TrimSpace(in.Description)
	in.DiscountType = strings.ToUpper(strings.TrimSpace(in.DiscountType))
	if !couponCodePattern.MatchString(in.Code) {
		return invalidCoupon("code must be 3-32 characters of A-Z, 0-9, _ or -")
	}
	if utf8.RuneCountInString(in.Description) > 300 {
		return invalidCoupon("description must be at most 300 characters")
	}
	switch in.DiscountType {
	case "PERCENT":
		if in.DiscountValue < 1 || in.DiscountValue > 100 {
			return invalidCoupon("percent discount must be between 1 and 100")
		}
	case "FIXED":
		if in.DiscountValue < 1 || in.DiscountValue > 100_000_000 {
			return invalidCoupon("fixed discount must be between 1 and 100000000")
		}
	default:
		return invalidCoupon("discount_type must be PERCENT or FIXED")
	}
	if in.MaxDiscount < 0 || in.MinOrderAmount < 0 || in.UsageLimit < 0 {
		return invalidCoupon("max_discount, min_order_amount and usage_limit must not be negative")
	}
	if in.StartsAt != nil && in.ExpiresAt != nil && !in.ExpiresAt.After(*in.StartsAt) {
		return invalidCoupon("expires_at must be after starts_at")
	}
	return nil
}

func mapCouponDBError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return ErrDuplicateCoupon
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrCouponNotFound
	}
	return err
}
