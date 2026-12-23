package order

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// couponCandidate is a coupon matching a code; a nil sellerID means platform-wide.
type couponCandidate struct {
	coupon   Coupon
	sellerID *uuid.UUID
}

type rowsQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// findCoupons returns the platform coupon first, then vouchers of the shops in the cart.
func findCoupons(ctx context.Context, q rowsQuerier, code string, sellerIDs []uuid.UUID, lock bool) ([]couponCandidate, error) {
	query := `
		SELECT id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		       usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at, seller_id
		FROM coupons
		WHERE UPPER(code) = UPPER($1) AND (seller_id IS NULL OR seller_id = ANY($2))
		ORDER BY seller_id NULLS FIRST`
	if lock {
		query += ` FOR UPDATE`
	}
	rows, err := q.Query(ctx, query, strings.TrimSpace(code), sellerIDs)
	if err != nil {
		return nil, fmt.Errorf("find coupons: %w", err)
	}
	defer rows.Close()

	var out []couponCandidate
	for rows.Next() {
		var cc couponCandidate
		c := &cc.coupon
		if err := rows.Scan(&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
			&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
			&c.IsActive, &c.CreatedAt, &c.UpdatedAt, &cc.sellerID); err != nil {
			return nil, fmt.Errorf("scan coupon: %w", err)
		}
		out = append(out, cc)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate coupons: %w", err)
	}
	return out, nil
}

// pickCoupon prefers a platform coupon, otherwise the shop voucher giving the largest discount.
func pickCoupon(candidates []couponCandidate, total int64, bySeller map[uuid.UUID]int64) (*couponCandidate, int64, error) {
	var best *couponCandidate
	var bestDiscount int64
	firstErr := error(ErrInvalidCoupon)
	for i := range candidates {
		cc := &candidates[i]
		base := total
		if cc.sellerID != nil {
			base = bySeller[*cc.sellerID]
		}
		_, discount, err := checkCouponRules(&cc.coupon, base)
		if cc.sellerID == nil {
			if err != nil {
				return nil, 0, err
			}
			return cc, discount, nil
		}
		if err != nil {
			firstErr = err
			continue
		}
		if discount > bestDiscount {
			best, bestDiscount = cc, discount
		}
	}
	if best == nil {
		return nil, 0, firstErr
	}
	return best, bestDiscount, nil
}

// splitDiscount puts a shop voucher on its own sub-order and spreads a platform one across all.
func splitDiscount(groups []SellerGroup, discount int64, sellerID *uuid.UUID) []int64 {
	subtotals := make([]int64, len(groups))
	for i, g := range groups {
		subtotals[i] = g.Subtotal
	}
	if sellerID == nil {
		return AllocateDiscount(subtotals, discount)
	}
	out := make([]int64, len(groups))
	for i, g := range groups {
		if g.SellerID == *sellerID {
			out[i] = discount
		}
	}
	return out
}
