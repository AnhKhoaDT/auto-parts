package order

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const orderCols = `id, order_code, seller_id, user_id, customer_name, phone, address, vin_note, total_amount,
	COALESCE(shipping_method, 'EXPRESS'), COALESCE(shipping_fee, 0), COALESCE(discount_amount, 0), coupon_code,
	payment_method, status, payment_expires_at, transfer_reported_at, platform_subsidy, vat_info, created_at, updated_at`

func scanOrder(row pgx.Row, o *Order, vat *[]byte) error {
	return row.Scan(&o.ID, &o.OrderCode, &o.SellerID, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount,
		&o.ShippingMethod, &o.ShippingFee, &o.DiscountAmount, &o.CouponCode,
		&o.PaymentMethod, &o.Status, &o.PaymentExpiresAt, &o.TransferredAt, &o.PlatformSubsidy, vat, &o.CreatedAt, &o.UpdatedAt)
}

type payee struct {
	ShopName, BankCode, BankName, AccountNo, AccountName string
}

type rowQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// loadPayee returns the shop's bank account, or the platform's when the shop has none.
func loadPayee(ctx context.Context, q rowQuerier, sellerID uuid.UUID) (payee, error) {
	var p payee
	err := q.QueryRow(ctx, `
		SELECT s.shop_name,
			CASE WHEN b.own THEN s.bank_code ELSE COALESCE(st.bank_code, '') END,
			CASE WHEN b.own THEN s.bank_name ELSE COALESCE(st.bank_name, '') END,
			CASE WHEN b.own THEN s.bank_account_number ELSE COALESCE(st.bank_account_number, '') END,
			CASE WHEN b.own THEN s.bank_account_name ELSE COALESCE(st.bank_account_name, '') END
		FROM sellers s
		CROSS JOIN LATERAL (SELECT NOT s.is_platform_owned AND s.bank_code <> '' AND s.bank_account_number <> '' AS own) b
		LEFT JOIN system_settings st ON st.id = 'default'
		WHERE s.id = $1`, sellerID).Scan(&p.ShopName, &p.BankCode, &p.BankName, &p.AccountNo, &p.AccountName)
	if err != nil {
		return payee{}, fmt.Errorf("load payee: %w", err)
	}
	return p, nil
}

// CheckoutByIdempotencyKey rebuilds an already placed checkout, nil when the key is unused.
func (r *Repository) CheckoutByIdempotencyKey(ctx context.Context, userID uuid.UUID, key string) (*Order, error) {
	var (
		code, groupCode string
		groupID         *uuid.UUID
		groupTotal      int64
	)
	err := r.pool.QueryRow(ctx, `
		SELECT o.order_code, o.parent_order_id, COALESCE(g.group_code, ''), COALESCE(g.total_amount, 0)
		FROM orders o LEFT JOIN checkout_groups g ON g.id = o.parent_order_id
		WHERE o.user_id = $1 AND o.idempotency_key = $2`, userID, key).Scan(&code, &groupID, &groupCode, &groupTotal)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("find checkout: %w", err)
	}
	first, err := r.GetOrderByCode(ctx, code)
	if err != nil || first == nil || groupID == nil {
		return first, err
	}
	rows, err := r.pool.Query(ctx, `SELECT order_code FROM orders WHERE parent_order_id = $1 ORDER BY order_code`, *groupID)
	if err != nil {
		return nil, fmt.Errorf("list checkout orders: %w", err)
	}
	codes, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, fmt.Errorf("scan checkout orders: %w", err)
	}
	subs := make([]Order, 0, len(codes))
	for _, c := range codes {
		o, err := r.GetOrderByCode(ctx, c)
		if err != nil {
			return nil, err
		}
		if o != nil {
			subs = append(subs, *o)
		}
	}
	first.GroupCode, first.GroupTotalAmount, first.SubOrders = groupCode, groupTotal, subs
	return first, nil
}
