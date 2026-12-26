package order

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Transition is one status change; SellerID and BuyerID narrow who may make it.
type Transition struct {
	Code, Status, Actor, Note string
	SellerID, BuyerID         *uuid.UUID
	Expired                   bool
}

// buyerMayCancel: only while no money has moved, so nothing has to be refunded.
func buyerMayCancel(prev, method string, reported bool) bool {
	if prev == "CHO_THANH_TOAN" {
		return !reported
	}
	return prev == "DANG_XU_LY" && (method == "COD" || method == "DEBT")
}

// checkTransition reports whether the order must move.
func checkTransition(t Transition, prev, method string, reported, expired bool) (bool, error) {
	if t.BuyerID != nil && (t.Status != "DA_HUY" || !buyerMayCancel(prev, method, reported)) {
		return false, ErrInvalidTransition
	}
	if t.Expired && (prev != "CHO_THANH_TOAN" || !expired) {
		return false, nil
	}
	if prev == t.Status {
		if t.Actor == "ADMIN" {
			return false, nil
		}
		return false, ErrInvalidTransition
	}
	if !allowedTransitions[prev][t.Status] {
		return false, ErrInvalidTransition
	}
	return true, nil
}

// splitFunding returns what the platform owes the shop for a discount and the shop's commission base.
func splitFunding(subtotal, discount int64, platformFunded bool) (subsidy, commissionBase int64) {
	if platformFunded {
		return discount, subtotal
	}
	return 0, subtotal - discount
}

// UpdateOrderStatus applies a transition with its stock, debt and coupon effects in one transaction.
func (r *Repository) UpdateOrderStatus(ctx context.Context, t Transition) (uuid.UUID, bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return uuid.Nil, false, fmt.Errorf("begin status tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var (
		orderID, sellerID       uuid.UUID
		prev, paymentMethod     string
		totalAmount             int64
		garageID, couponID, gid *uuid.UUID
		couponCode              *string
		reported, expired       bool
	)
	err = tx.QueryRow(ctx, `
		SELECT id, seller_id, status, payment_method, total_amount, garage_id, coupon_id, coupon_code, parent_order_id,
			transfer_reported_at IS NOT NULL, COALESCE(payment_expires_at < NOW(), FALSE)
		FROM orders
		WHERE order_code = $1 AND ($2::uuid IS NULL OR seller_id = $2) AND ($3::uuid IS NULL OR user_id = $3)
		FOR UPDATE`, t.Code, t.SellerID, t.BuyerID,
	).Scan(&orderID, &sellerID, &prev, &paymentMethod, &totalAmount, &garageID, &couponID, &couponCode, &gid, &reported, &expired)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, false, ErrOrderNotFound
	}
	if err != nil {
		return uuid.Nil, false, fmt.Errorf("lock order: %w", err)
	}

	changed, err := checkTransition(t, prev, paymentMethod, reported, expired)
	if err != nil || !changed {
		return orderID, false, err
	}

	if _, err := tx.Exec(ctx, `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, t.Status, orderID); err != nil {
		return uuid.Nil, false, fmt.Errorf("update order status: %w", err)
	}
	note := t.Note
	if note == "" {
		note = prev + " -> " + t.Status
	}
	if _, err := tx.Exec(ctx, `INSERT INTO order_status_history (order_id, status, note, actor) VALUES ($1, $2, $3, $4)`,
		orderID, t.Status, note, t.Actor); err != nil {
		return uuid.Nil, false, fmt.Errorf("record status history: %w", err)
	}

	if t.Status == "DA_HUY" {
		if paymentMethod == "DEBT" && garageID != nil {
			if _, err := tx.Exec(ctx, `UPDATE b2b_garages SET current_debt = GREATEST(0, current_debt - $1), updated_at = NOW() WHERE id = $2`,
				totalAmount, *garageID); err != nil {
				return uuid.Nil, false, fmt.Errorf("revert garage debt: %w", err)
			}
		}
		if couponCode != nil {
			if err := returnCouponUse(ctx, tx, orderID, sellerID, couponID, gid, *couponCode); err != nil {
				return uuid.Nil, false, err
			}
		}
	}

	if prev == "CHO_THANH_TOAN" || t.Status == "DA_HUY" {
		if err := reconcileOrderItemsStockTx(ctx, tx, orderID, prev, t.Status); err != nil {
			return uuid.Nil, false, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return uuid.Nil, false, fmt.Errorf("commit status: %w", err)
	}
	return orderID, true, nil
}

// returnCouponUse gives the use back once every order of the checkout that used it is cancelled.
func returnCouponUse(ctx context.Context, tx pgx.Tx, orderID, sellerID uuid.UUID, couponID, groupID *uuid.UUID, code string) error {
	var id uuid.UUID
	err := tx.QueryRow(ctx, `
		SELECT id FROM coupons
		WHERE id = $1 OR ($1::uuid IS NULL AND UPPER(code) = UPPER($2) AND (seller_id IS NULL OR seller_id = $3))
		ORDER BY seller_id NULLS FIRST LIMIT 1 FOR UPDATE`, couponID, code, sellerID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("lock coupon: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW()
		WHERE id = $1 AND NOT EXISTS (
			SELECT 1 FROM orders WHERE parent_order_id = $2 AND id <> $3 AND coupon_code = $4 AND status <> 'DA_HUY')`,
		id, groupID, orderID, code); err != nil {
		return fmt.Errorf("return coupon use: %w", err)
	}
	return nil
}

// ExpiredOrderCodes lists unpaid orders whose reservation window has passed.
func (r *Repository) ExpiredOrderCodes(ctx context.Context) ([]string, error) {
	rows, err := r.pool.Query(ctx, `SELECT order_code FROM orders WHERE status = 'CHO_THANH_TOAN' AND payment_expires_at < NOW() LIMIT 50`)
	if err != nil {
		return nil, fmt.Errorf("query expired orders: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// ReportTransfer records the buyer's claim of payment and stops the auto-cancel; repeats are harmless.
func (r *Repository) ReportTransfer(ctx context.Context, code string, userID uuid.UUID) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		WITH moved AS (
			UPDATE orders SET transfer_reported_at = NOW(), payment_expires_at = NULL, updated_at = NOW()
			WHERE order_code = $1 AND user_id = $2 AND status = 'CHO_THANH_TOAN' AND payment_method = 'VIETQR'
				AND transfer_reported_at IS NULL
			RETURNING id, status)
		INSERT INTO order_status_history (order_id, status, note, actor)
		SELECT id, status, 'TRANSFER_REPORTED', 'USER' FROM moved`, code, userID)
	if err != nil {
		return false, fmt.Errorf("report transfer: %w", err)
	}
	if tag.RowsAffected() == 1 {
		return true, nil
	}
	var reported bool
	err = r.pool.QueryRow(ctx, `SELECT transfer_reported_at IS NOT NULL AND status <> 'DA_HUY' FROM orders WHERE order_code = $1 AND user_id = $2`, code, userID).Scan(&reported)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, ErrOrderNotFound
	}
	if err != nil {
		return false, fmt.Errorf("read transfer state: %w", err)
	}
	if !reported {
		return false, ErrInvalidTransition
	}
	return false, nil
}
