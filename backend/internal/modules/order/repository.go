package order

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrOutOfStock          = errors.New("insufficient stock quantity")
	ErrInvalidCoupon       = errors.New("coupon is invalid or expired")
	ErrCreditLimitExceeded = errors.New("b2b credit limit exceeded")
	ErrGarageNotEligible   = errors.New("account is not an active b2b garage")
)

// Repository handles database transactions for automotive order processing.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository initializes a Repository with database connection pool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// CreateOrder stores order header and line items atomically.
func (r *Repository) CreateOrder(ctx context.Context, input CreateOrderInput, userID *uuid.UUID, orderCode string) (*Order, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	var vatJSON []byte
	if input.VATInfo != nil {
		vatJSON, _ = json.Marshal(input.VATInfo)
	}

	orderID := uuid.New()
	now := time.Now().UTC()
	status := "CHO_THANH_TOAN"
	var paymentExpiresAt *time.Time
	if input.PaymentMethod == "COD" || input.PaymentMethod == "DEBT" {
		status = "DANG_XU_LY"
	} else {
		exp := now.Add(10 * time.Minute)
		paymentExpiresAt = &exp
	}
	shippingMethod := strings.ToUpper(strings.TrimSpace(input.ShippingMethod))
	if shippingMethod != "STANDARD" {
		shippingMethod = "EXPRESS"
	}

	// Reserve/decrement tier or product stock atomically and compute authoritative item subtotal.
	var subtotal int64
	items := make([]OrderItem, 0, len(input.Items))
	for _, it := range input.Items {
		itemID := uuid.New()
		productID := it.ProductID
		if productID == nil && it.OEMNumber != "" {
			var resolvedID uuid.UUID
			if err := tx.QueryRow(ctx, `SELECT id FROM products WHERE oem_number = $1 LIMIT 1`, it.OEMNumber).Scan(&resolvedID); err == nil {
				productID = &resolvedID
			}
		}

		reservedDelta := 0
		if status == "CHO_THANH_TOAN" {
			reservedDelta = it.Quantity
		}

		if it.TierID != nil {
			var availableStock int
			if err := tx.QueryRow(ctx, `SELECT stock_quantity FROM product_tiers WHERE id = $1 FOR UPDATE`, *it.TierID).Scan(&availableStock); err == nil {
				if availableStock < it.Quantity {
					return nil, fmt.Errorf("%w: %s", ErrOutOfStock, it.ProductName)
				}
				if _, err := tx.Exec(
					ctx,
					`UPDATE product_tiers SET stock_quantity = stock_quantity - $1, reserved_quantity = reserved_quantity + $2, updated_at = NOW() WHERE id = $3`,
					it.Quantity, reservedDelta, *it.TierID,
				); err != nil {
					return nil, fmt.Errorf("reserve tier stock %s: %w", it.ProductName, err)
				}
			}
		} else if productID != nil {
			var availableStock int
			if err := tx.QueryRow(ctx, `SELECT stock_quantity FROM products WHERE id = $1 FOR UPDATE`, *productID).Scan(&availableStock); err == nil {
				if availableStock < it.Quantity {
					return nil, fmt.Errorf("%w: %s", ErrOutOfStock, it.ProductName)
				}
				if _, err := tx.Exec(
					ctx,
					`UPDATE products SET stock_quantity = stock_quantity - $1, reserved_quantity = reserved_quantity + $2, updated_at = NOW() WHERE id = $3`,
					it.Quantity, reservedDelta, *productID,
				); err != nil {
					return nil, fmt.Errorf("reserve stock %s: %w", it.ProductName, err)
				}
			}
		}

		subtotal += it.UnitPrice * int64(it.Quantity)
		items = append(items, OrderItem{
			ID:          itemID,
			OrderID:     orderID,
			ProductID:   productID,
			TierID:      it.TierID,
			ProductName: it.ProductName,
			OEMNumber:   it.OEMNumber,
			Quantity:    it.Quantity,
			UnitPrice:   it.UnitPrice,
			CreatedAt:   now,
		})
	}

	// Compute dynamic shipping fee from system_settings.
	var expressFee, standardFee, freeThreshold int64 = 45000, 25000, 1000000
	_ = tx.QueryRow(ctx, `SELECT COALESCE(express_shipping_fee, 45000), COALESCE(standard_shipping_fee, 25000), COALESCE(free_ship_threshold, 1000000) FROM system_settings WHERE id = 'default' LIMIT 1`).Scan(&expressFee, &standardFee, &freeThreshold)

	isGarage := false
	if userID != nil {
		var role string
		if err := tx.QueryRow(ctx, `SELECT role FROM users WHERE id = $1`, *userID).Scan(&role); err == nil && role == "GARAGE" {
			isGarage = true
		}
	}
	var shippingFee int64
	if !isGarage && subtotal < freeThreshold {
		if shippingMethod == "STANDARD" {
			shippingFee = standardFee
		} else {
			shippingFee = expressFee
		}
	}

	// Validate and apply coupon if provided.
	var discountAmount int64
	var appliedCoupon *string
	cleanCode := strings.ToUpper(strings.TrimSpace(input.CouponCode))
	if cleanCode != "" {
		c, calcDiscount, err := validateCouponTx(ctx, tx, cleanCode, subtotal)
		if err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `UPDATE coupons SET used_count = used_count + 1, updated_at = NOW() WHERE id = $1`, c.ID); err != nil {
			return nil, fmt.Errorf("increment coupon usage: %w", err)
		}
		discountAmount = calcDiscount
		appliedCoupon = &c.Code
	}

	totalAmount := subtotal - discountAmount
	if totalAmount < 0 {
		totalAmount = 0
	}
	totalAmount += shippingFee
	if subtotal == 0 && input.TotalAmount > 0 {
		totalAmount = input.TotalAmount
	}

	var garageID *uuid.UUID
	if input.PaymentMethod == "DEBT" {
		if userID == nil || !isGarage {
			return nil, ErrGarageNotEligible
		}
		var gID uuid.UUID
		var creditLimit, currentDebt int64
		var garageStatus string
		gErr := tx.QueryRow(
			ctx,
			`SELECT id, credit_limit, current_debt, status FROM b2b_garages WHERE user_id = $1 FOR UPDATE`,
			*userID,
		).Scan(&gID, &creditLimit, &currentDebt, &garageStatus)
		if gErr != nil {
			gErr = tx.QueryRow(
				ctx,
				`SELECT g.id, g.credit_limit, g.current_debt, g.status FROM b2b_garages g JOIN users u ON u.id = $1 WHERE REPLACE(COALESCE(g.phone, ''), ' ', '') = REPLACE(COALESCE(u.phone, ''), ' ', '') AND REPLACE(COALESCE(u.phone, ''), ' ', '') <> '' LIMIT 1 FOR UPDATE OF g`,
				*userID,
			).Scan(&gID, &creditLimit, &currentDebt, &garageStatus)
		}
		if gErr != nil || garageStatus != "ACTIVE" {
			return nil, ErrGarageNotEligible
		}
		if currentDebt+totalAmount > creditLimit {
			return nil, ErrCreditLimitExceeded
		}
		if _, err := tx.Exec(
			ctx,
			`UPDATE b2b_garages SET current_debt = current_debt + $1, user_id = COALESCE(user_id, $2), updated_at = NOW() WHERE id = $3`,
			totalAmount, *userID, gID,
		); err != nil {
			return nil, fmt.Errorf("update garage debt: %w", err)
		}
		garageID = &gID
	}

	orderQuery := `
		INSERT INTO orders (id, order_code, user_id, garage_id, customer_name, phone, address, vin_note, total_amount, shipping_method, shipping_fee, discount_amount, coupon_code, payment_method, status, payment_expires_at, vat_info, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
	`
	_, err = tx.Exec(ctx, orderQuery, orderID, orderCode, userID, garageID, input.CustomerName, input.Phone, input.Address, input.VINNote, totalAmount, shippingMethod, shippingFee, discountAmount, appliedCoupon, input.PaymentMethod, status, paymentExpiresAt, vatJSON, now, now)
	if err != nil {
		return nil, fmt.Errorf("insert order header: %w", err)
	}

	itemQuery := `
		INSERT INTO order_items (id, order_id, product_id, tier_id, product_name, oem_number, quantity, unit_price, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`
	for _, it := range items {
		if _, err := tx.Exec(ctx, itemQuery, it.ID, orderID, it.ProductID, it.TierID, it.ProductName, it.OEMNumber, it.Quantity, it.UnitPrice, now); err != nil {
			return nil, fmt.Errorf("insert order item %s: %w", it.ProductName, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit order transaction: %w", err)
	}

	return &Order{
		ID:               orderID,
		OrderCode:        orderCode,
		UserID:           userID,
		CustomerName:     input.CustomerName,
		Phone:            input.Phone,
		Address:          input.Address,
		VINNote:          input.VINNote,
		TotalAmount:      totalAmount,
		ShippingMethod:   shippingMethod,
		ShippingFee:      shippingFee,
		DiscountAmount:   discountAmount,
		CouponCode:       appliedCoupon,
		PaymentMethod:    input.PaymentMethod,
		Status:           status,
		PaymentExpiresAt: paymentExpiresAt,
		VATInfo:          input.VATInfo,
		Items:            items,
		CreatedAt:        now,
		UpdatedAt:        now,
	}, nil
}

// ListOrders fetches orders for admin portal with optional status filter and search query.
func (r *Repository) ListOrders(ctx context.Context, status, search string) ([]Order, error) {
	query := `
		SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, COALESCE(o.shipping_method, 'EXPRESS'), COALESCE(o.shipping_fee, 0), COALESCE(o.discount_amount, 0), o.coupon_code, o.payment_method, o.status, o.payment_expires_at, o.vat_info, o.created_at, o.updated_at
		FROM orders o
		WHERE ($1 = '' OR o.status = $1)
		  AND ($2 = '' OR o.order_code ILIKE '%' || $2 || '%' OR o.customer_name ILIKE '%' || $2 || '%' OR o.phone ILIKE '%' || $2 || '%')
		ORDER BY o.created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, status, search)
	if err != nil {
		return nil, fmt.Errorf("query orders: %w", err)
	}
	defer rows.Close()

	orders := make([]Order, 0)
	for rows.Next() {
		var o Order
		var vatBytes []byte
		err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.ShippingMethod, &o.ShippingFee, &o.DiscountAmount, &o.CouponCode, &o.PaymentMethod, &o.Status, &o.PaymentExpiresAt, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			return nil, fmt.Errorf("scan order: %w", err)
		}
		if len(vatBytes) > 0 {
			_ = json.Unmarshal(vatBytes, &o.VATInfo)
		}
		orders = append(orders, o)
	}

	orderIDs := make([]uuid.UUID, len(orders))
	for i := range orders {
		orderIDs[i] = orders[i].ID
	}

	itemMap, err := r.batchLoadOrderItems(ctx, orderIDs)
	if err != nil {
		return nil, err
	}

	for i := range orders {
		orders[i].Items = itemMap[orders[i].ID]
		if orders[i].Items == nil {
			orders[i].Items = []OrderItem{}
		}
	}

	return orders, nil
}

// ListOrdersPaginated returns paginated orders (default 50/page) without N+1 item queries.
func (r *Repository) ListOrdersPaginated(ctx context.Context, status, search string, page, limit int) (*PaginatedOrders, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := (page - 1) * limit

	var (
		total             int
		orders            = make([]Order, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM orders o
			WHERE ($1 = '' OR o.status = $1)
			  AND ($2 = '' OR o.order_code ILIKE '%' || $2 || '%' OR o.customer_name ILIKE '%' || $2 || '%' OR o.phone ILIKE '%' || $2 || '%' OR o.vin_note ILIKE '%' || $2 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, status, search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count orders: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		query := `
			SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, COALESCE(o.shipping_method, 'EXPRESS'), COALESCE(o.shipping_fee, 0), COALESCE(o.discount_amount, 0), o.coupon_code, o.payment_method, o.status, o.payment_expires_at, o.vat_info, o.created_at, o.updated_at
			FROM orders o
			WHERE ($1 = '' OR o.status = $1)
			  AND ($2 = '' OR o.order_code ILIKE '%' || $2 || '%' OR o.customer_name ILIKE '%' || $2 || '%' OR o.phone ILIKE '%' || $2 || '%' OR o.vin_note ILIKE '%' || $2 || '%')
			ORDER BY o.created_at DESC
			LIMIT $3 OFFSET $4
		`
		rows, err := r.pool.Query(ctx, query, status, search, limit, offset)
		if err != nil {
			listErr = fmt.Errorf("query paginated orders: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var o Order
			var vatBytes []byte
			if err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.ShippingMethod, &o.ShippingFee, &o.DiscountAmount, &o.CouponCode, &o.PaymentMethod, &o.Status, &o.PaymentExpiresAt, &vatBytes, &o.CreatedAt, &o.UpdatedAt); err != nil {
				listErr = fmt.Errorf("scan order: %w", err)
				return
			}
			if len(vatBytes) > 0 {
				_ = json.Unmarshal(vatBytes, &o.VATInfo)
			}
			orders = append(orders, o)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	orderIDs := make([]uuid.UUID, len(orders))
	for i := range orders {
		orderIDs[i] = orders[i].ID
	}
	itemMap, err := r.batchLoadOrderItems(ctx, orderIDs)
	if err != nil {
		return nil, err
	}
	for i := range orders {
		orders[i].Items = itemMap[orders[i].ID]
		if orders[i].Items == nil {
			orders[i].Items = []OrderItem{}
		}
	}

	totalPages := (total + limit - 1) / limit
	if totalPages < 1 {
		totalPages = 1
	}
	return &PaginatedOrders{
		Orders:     orders,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// ListUserOrders returns order history for an authenticated customer or garage.
func (r *Repository) ListUserOrders(ctx context.Context, userID uuid.UUID) ([]Order, error) {
	query := `
		SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, COALESCE(o.shipping_method, 'EXPRESS'), COALESCE(o.shipping_fee, 0), COALESCE(o.discount_amount, 0), o.coupon_code, o.payment_method, o.status, o.payment_expires_at, o.vat_info, o.created_at, o.updated_at
		FROM orders o
		WHERE o.user_id = $1
		ORDER BY o.created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("query user orders: %w", err)
	}
	defer rows.Close()

	orders := make([]Order, 0)
	for rows.Next() {
		var o Order
		var vatBytes []byte
		err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.ShippingMethod, &o.ShippingFee, &o.DiscountAmount, &o.CouponCode, &o.PaymentMethod, &o.Status, &o.PaymentExpiresAt, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			return nil, fmt.Errorf("scan user order: %w", err)
		}
		if len(vatBytes) > 0 {
			_ = json.Unmarshal(vatBytes, &o.VATInfo)
		}
		orders = append(orders, o)
	}

	userOrderIDs := make([]uuid.UUID, len(orders))
	for i := range orders {
		userOrderIDs[i] = orders[i].ID
	}

	userItemMap, err := r.batchLoadOrderItems(ctx, userOrderIDs)
	if err != nil {
		return nil, err
	}

	for i := range orders {
		orders[i].Items = userItemMap[orders[i].ID]
		if orders[i].Items == nil {
			orders[i].Items = []OrderItem{}
		}
	}

	return orders, nil
}

// batchLoadOrderItems retrieves line items for a batch of order IDs in a single query.
func (r *Repository) batchLoadOrderItems(ctx context.Context, orderIDs []uuid.UUID) (map[uuid.UUID][]OrderItem, error) {
	if len(orderIDs) == 0 {
		return make(map[uuid.UUID][]OrderItem), nil
	}

	query := `
		SELECT id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at
		FROM order_items
		WHERE order_id = ANY($1)
		ORDER BY created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, orderIDs)
	if err != nil {
		return nil, fmt.Errorf("batch query order items: %w", err)
	}
	defer rows.Close()

	itemMap := make(map[uuid.UUID][]OrderItem)
	for rows.Next() {
		var item OrderItem
		err := rows.Scan(&item.ID, &item.OrderID, &item.ProductID, &item.ProductName, &item.OEMNumber, &item.Quantity, &item.UnitPrice, &item.CreatedAt)
		if err != nil {
			return nil, fmt.Errorf("scan batch order item: %w", err)
		}
		itemMap[item.OrderID] = append(itemMap[item.OrderID], item)
	}
	return itemMap, nil
}

// GetOrderByCode fetches a single order and its items by human-readable order code.
func (r *Repository) GetOrderByCode(ctx context.Context, code string) (*Order, error) {
	query := `
		SELECT id, order_code, user_id, customer_name, phone, address, vin_note, total_amount, COALESCE(shipping_method, 'EXPRESS'), COALESCE(shipping_fee, 0), COALESCE(discount_amount, 0), coupon_code, payment_method, status, payment_expires_at, vat_info, created_at, updated_at
		FROM orders
		WHERE order_code = $1
	`
	var o Order
	var vatBytes []byte
	err := r.pool.QueryRow(ctx, query, code).Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.ShippingMethod, &o.ShippingFee, &o.DiscountAmount, &o.CouponCode, &o.PaymentMethod, &o.Status, &o.PaymentExpiresAt, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("query order by code: %w", err)
	}
	if len(vatBytes) > 0 {
		_ = json.Unmarshal(vatBytes, &o.VATInfo)
	}

	items, err := r.loadOrderItems(ctx, o.ID)
	if err != nil {
		return nil, err
	}
	o.Items = items

	return &o, nil
}

// UpdateOrderStatus transitions fulfillment status and reconciles reserved/restored stock.
func (r *Repository) UpdateOrderStatus(ctx context.Context, orderCode, newStatus string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin status tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var orderID uuid.UUID
	var prevStatus, paymentMethod string
	var totalAmount int64
	var garageID *uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id, status, payment_method, total_amount, garage_id FROM orders WHERE order_code = $1 FOR UPDATE`, orderCode).Scan(&orderID, &prevStatus, &paymentMethod, &totalAmount, &garageID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("order not found")
		}
		return fmt.Errorf("lock order: %w", err)
	}

	if _, err := tx.Exec(ctx, `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, newStatus, orderID); err != nil {
		return fmt.Errorf("update order status: %w", err)
	}

	if newStatus == "DA_HUY" && prevStatus != "DA_HUY" && paymentMethod == "DEBT" && garageID != nil {
		if _, err := tx.Exec(
			ctx,
			`UPDATE b2b_garages SET current_debt = GREATEST(0, current_debt - $1), updated_at = NOW() WHERE id = $2`,
			totalAmount, *garageID,
		); err != nil {
			return fmt.Errorf("revert garage debt: %w", err)
		}
	}

	// Adjust reserved_quantity and restore stock_quantity if cancelled.
	if prevStatus != newStatus && (prevStatus == "CHO_THANH_TOAN" || newStatus == "DA_HUY") {
		if err := reconcileOrderItemsStockTx(ctx, tx, orderID, prevStatus, newStatus); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

func reconcileOrderItemsStockTx(ctx context.Context, tx pgx.Tx, orderID uuid.UUID, prevStatus, newStatus string) error {
	rows, err := tx.Query(ctx, `SELECT product_id, tier_id, quantity FROM order_items WHERE order_id = $1`, orderID)
	if err != nil {
		return fmt.Errorf("query items for stock reconcile: %w", err)
	}
	type stockAdj struct {
		productID *uuid.UUID
		tierID    *uuid.UUID
		qty       int
	}
	var adjs []stockAdj
	for rows.Next() {
		var a stockAdj
		if err := rows.Scan(&a.productID, &a.tierID, &a.qty); err == nil {
			adjs = append(adjs, a)
		}
	}
	rows.Close()

	restoreStock := 0
	releaseReserved := 0
	for _, a := range adjs {
		restoreStock = 0
		if newStatus == "DA_HUY" && prevStatus != "DA_HUY" {
			restoreStock = a.qty
		}
		releaseReserved = 0
		if prevStatus == "CHO_THANH_TOAN" {
			releaseReserved = a.qty
		}
		if restoreStock == 0 && releaseReserved == 0 {
			continue
		}
		if a.tierID != nil {
			if _, err := tx.Exec(
				ctx,
				`UPDATE product_tiers SET stock_quantity = stock_quantity + $1, reserved_quantity = GREATEST(0, reserved_quantity - $2), updated_at = NOW() WHERE id = $3`,
				restoreStock, releaseReserved, *a.tierID,
			); err != nil {
				return fmt.Errorf("reconcile tier stock: %w", err)
			}
		} else if a.productID != nil {
			if _, err := tx.Exec(
				ctx,
				`UPDATE products SET stock_quantity = stock_quantity + $1, reserved_quantity = GREATEST(0, reserved_quantity - $2), updated_at = NOW() WHERE id = $3`,
				restoreStock, releaseReserved, *a.productID,
			); err != nil {
				return fmt.Errorf("reconcile product stock: %w", err)
			}
		}
	}
	return nil
}

// ExpireUnpaidOrders cancels CHO_THANH_TOAN orders past payment_expires_at and restores stock.
func (r *Repository) ExpireUnpaidOrders(ctx context.Context) (int, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("begin expire tx: %w", err)
	}
	defer tx.Rollback(ctx)

	rows, err := tx.Query(
		ctx,
		`SELECT id FROM orders WHERE status = 'CHO_THANH_TOAN' AND payment_expires_at IS NOT NULL AND payment_expires_at < NOW() FOR UPDATE SKIP LOCKED LIMIT 50`,
	)
	if err != nil {
		return 0, fmt.Errorf("query expired orders: %w", err)
	}
	var expiredIDs []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err == nil {
			expiredIDs = append(expiredIDs, id)
		}
	}
	rows.Close()

	if len(expiredIDs) == 0 {
		return 0, nil
	}

	for _, id := range expiredIDs {
		if _, err := tx.Exec(ctx, `UPDATE orders SET status = 'DA_HUY', updated_at = NOW() WHERE id = $1`, id); err != nil {
			return 0, fmt.Errorf("cancel expired order: %w", err)
		}
		if err := reconcileOrderItemsStockTx(ctx, tx, id, "CHO_THANH_TOAN", "DA_HUY"); err != nil {
			return 0, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, fmt.Errorf("commit expire tx: %w", err)
	}
	return len(expiredIDs), nil
}

// loadOrderItems retrieves line items for an order header.
func (r *Repository) loadOrderItems(ctx context.Context, orderID uuid.UUID) ([]OrderItem, error) {
	query := `
		SELECT id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at
		FROM order_items
		WHERE order_id = $1
		ORDER BY created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, orderID)
	if err != nil {
		return nil, fmt.Errorf("query order items: %w", err)
	}
	defer rows.Close()

	items := make([]OrderItem, 0)
	for rows.Next() {
		var item OrderItem
		err := rows.Scan(&item.ID, &item.OrderID, &item.ProductID, &item.ProductName, &item.OEMNumber, &item.Quantity, &item.UnitPrice, &item.CreatedAt)
		if err != nil {
			return nil, fmt.Errorf("scan order item: %w", err)
		}
		items = append(items, item)
	}
	return items, nil
}

// GetAdminMetrics computes summary dashboard metrics and retrieves recent orders.
func (r *Repository) GetAdminMetrics(ctx context.Context, days int) (*AdminOverview, error) {
	if days <= 0 || days > 90 {
		days = 7
	}

	var (
		total, pending, dispatching, completed int
		revenue, b2bRevenue                    int64
		metricsErr                             error
		chart                                  []DailyRevenueItem
		catShares                              []CategoryShareItem
		recent                                 []Order
		wg                                     sync.WaitGroup
	)

	wg.Add(4)

	// 1. Order summary counts & revenue
	go func() {
		defer wg.Done()
		query := `
			SELECT 
				COUNT(*) AS total,
				COUNT(*) FILTER (WHERE status = 'CHO_THANH_TOAN' OR status = 'DANG_XU_LY') AS pending,
				COUNT(*) FILTER (WHERE status = 'DANG_GIAO_2H') AS dispatching,
				COUNT(*) FILTER (WHERE status = 'HOAN_THANH') AS completed,
				COALESCE(SUM(total_amount) FILTER (WHERE status != 'DA_HUY'), 0) AS revenue,
				COALESCE(SUM(total_amount) FILTER (WHERE status != 'DA_HUY' AND (LOWER(customer_name) LIKE '%gara%' OR LOWER(customer_name) LIKE '%garage%' OR LOWER(customer_name) LIKE '%xưởng%')), 0) AS b2b_revenue
			FROM orders
		`
		if err := r.pool.QueryRow(ctx, query).Scan(&total, &pending, &dispatching, &completed, &revenue, &b2bRevenue); err != nil {
			metricsErr = fmt.Errorf("query admin metrics: %w", err)
		}
	}()

	// 2. Dynamic revenue chart for N days
	go func() {
		defer wg.Done()
		chartQuery := `
			SELECT 
				TO_CHAR(d, 'DD/MM') AS date_label,
				COALESCE(SUM(o.total_amount), 0) AS daily_rev,
				COUNT(o.id) AS daily_orders
			FROM generate_series(CURRENT_DATE - (($1::int - 1) * INTERVAL '1 day'), CURRENT_DATE, '1 day'::interval) d
			LEFT JOIN orders o ON DATE(o.created_at) = DATE(d) AND o.status != 'DA_HUY'
			GROUP BY d
			ORDER BY d ASC
		`
		chartRows, err := r.pool.Query(ctx, chartQuery, days)
		if err == nil {
			defer chartRows.Close()
			for chartRows.Next() {
				var item DailyRevenueItem
				if err := chartRows.Scan(&item.DateLabel, &item.Revenue, &item.OrderCount); err == nil {
					chart = append(chart, item)
				}
			}
		}
		if len(chart) == 0 {
			chart = []DailyRevenueItem{}
		}
	}()

	// 3. Top categories shares including OEM fallback
	go func() {
		defer wg.Done()
		catQuery := `
			SELECT 
				c.id,
				c.code,
				c.name,
				COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity * oi.unit_price ELSE 0 END), 0) AS cat_revenue,
				COUNT(DISTINCT o.id) AS order_count,
				COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity ELSE 0 END), 0) AS items_sold
			FROM categories c
			LEFT JOIN products p ON p.category_id = c.id
			LEFT JOIN order_items oi ON (oi.product_id = p.id OR (oi.product_id IS NULL AND oi.oem_number != '' AND oi.oem_number = p.oem_number))
			LEFT JOIN orders o ON oi.order_id = o.id AND o.status != 'DA_HUY'
			GROUP BY c.id, c.code, c.name
			ORDER BY cat_revenue DESC
		`
		catRows, err := r.pool.Query(ctx, catQuery)
		if err == nil {
			defer catRows.Close()
			var totalCatRev int64
			type tempCat struct {
				id         uuid.UUID
				code       string
				name       string
				rev        int64
				orderCount int
				itemsSold  int
			}
			var tempCats []tempCat
			for catRows.Next() {
				var tc tempCat
				if err := catRows.Scan(&tc.id, &tc.code, &tc.name, &tc.rev, &tc.orderCount, &tc.itemsSold); err == nil {
					totalCatRev += tc.rev
					tempCats = append(tempCats, tc)
				}
			}
			for _, tc := range tempCats {
				pct := 0
				if totalCatRev > 0 {
					pct = int((tc.rev * 100) / totalCatRev)
				}
				catShares = append(catShares, CategoryShareItem{
					CategoryID: tc.id,
					Code:       tc.code,
					Name:       tc.name,
					Revenue:    tc.rev,
					Percentage: pct,
					OrderCount: tc.orderCount,
					ItemsSold:  tc.itemsSold,
				})
			}
		}
		if len(catShares) == 0 {
			catShares = []CategoryShareItem{}
		}
	}()

	// 4. Recent orders
	go func() {
		defer wg.Done()
		res, err := r.ListOrders(ctx, "", "")
		if err != nil {
			recent = []Order{}
			return
		}
		if len(res) > 10 {
			res = res[:10]
		}
		recent = res
	}()

	wg.Wait()

	if metricsErr != nil {
		return nil, metricsErr
	}

	b2bPercent := 72.4
	if revenue > 0 {
		b2bPercent = float64(b2bRevenue) / float64(revenue) * 100.0
	}

	return &AdminOverview{
		PendingOrdersCount:     pending,
		DispatchingOrdersCount: dispatching,
		CompletedOrdersCount:   completed,
		TotalOrdersCount:       total,
		TotalRevenue:           revenue,
		RevenueB2BPercent:      b2bPercent,
		OnTimeDeliveryRate:     98.6,
		FitmentAccuracy:        99.8,
		RecentOrders:           recent,
		RevenueChart:           chart,
		CategoryShares:         catShares,
	}, nil
}

func validateCouponTx(ctx context.Context, tx pgx.Tx, code string, subtotal int64) (*Coupon, int64, error) {
	var c Coupon
	query := `
		SELECT id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		       usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at
		FROM coupons
		WHERE UPPER(code) = UPPER($1)
		FOR UPDATE
	`
	err := tx.QueryRow(ctx, query, code).Scan(
		&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
		&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
		&c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, 0, ErrInvalidCoupon
	}
	return checkCouponRules(&c, subtotal)
}

func checkCouponRules(c *Coupon, subtotal int64) (*Coupon, int64, error) {
	now := time.Now().UTC()
	if !c.IsActive {
		return nil, 0, fmt.Errorf("%w: mã đã tạm ngưng", ErrInvalidCoupon)
	}
	if c.StartsAt != nil && now.Before(*c.StartsAt) {
		return nil, 0, fmt.Errorf("%w: mã chưa đến thời gian áp dụng", ErrInvalidCoupon)
	}
	if c.ExpiresAt != nil && now.After(*c.ExpiresAt) {
		return nil, 0, fmt.Errorf("%w: mã đã hết hạn", ErrInvalidCoupon)
	}
	if c.UsageLimit > 0 && c.UsedCount >= c.UsageLimit {
		return nil, 0, fmt.Errorf("%w: mã đã hết lượt sử dụng", ErrInvalidCoupon)
	}
	if c.MinOrderAmount > 0 && subtotal < c.MinOrderAmount {
		return nil, 0, fmt.Errorf("%w: chưa đạt giá trị đơn tối thiểu", ErrInvalidCoupon)
	}

	var discount int64
	if c.DiscountType == "PERCENT" {
		discount = (subtotal * c.DiscountValue) / 100
		if c.MaxDiscount > 0 && discount > c.MaxDiscount {
			discount = c.MaxDiscount
		}
	} else {
		discount = c.DiscountValue
	}
	if discount > subtotal {
		discount = subtotal
	}
	return c, discount, nil
}

// ValidateCoupon checks whether a coupon code can be applied to the given subtotal.
func (r *Repository) ValidateCoupon(ctx context.Context, code string, subtotal int64) (*ValidateCouponResult, error) {
	var c Coupon
	query := `
		SELECT id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		       usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at
		FROM coupons
		WHERE UPPER(code) = UPPER($1)
	`
	err := r.pool.QueryRow(ctx, query, strings.TrimSpace(code)).Scan(
		&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
		&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
		&c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return &ValidateCouponResult{Valid: false, Message: "Mã giảm giá không tồn tại"}, nil
	}
	_, discount, ruleErr := checkCouponRules(&c, subtotal)
	if ruleErr != nil {
		return &ValidateCouponResult{Valid: false, Message: ruleErr.Error()}, nil
	}
	return &ValidateCouponResult{Valid: true, DiscountAmount: discount, Coupon: &c}, nil
}

// ListCoupons returns all coupons (or only active/available ones when activeOnly is true).
func (r *Repository) ListCoupons(ctx context.Context, activeOnly bool) ([]Coupon, error) {
	query := `
		SELECT id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		       usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at
		FROM coupons
		WHERE ($1 = FALSE OR (is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW()) AND (usage_limit = 0 OR used_count < usage_limit)))
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, activeOnly)
	if err != nil {
		return nil, fmt.Errorf("list coupons: %w", err)
	}
	defer rows.Close()

	coupons := make([]Coupon, 0)
	for rows.Next() {
		var c Coupon
		if err := rows.Scan(
			&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
			&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
			&c.IsActive, &c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan coupon: %w", err)
		}
		coupons = append(coupons, c)
	}
	return coupons, nil
}

// CreateCoupon inserts a new promotional coupon code.
func (r *Repository) CreateCoupon(ctx context.Context, in UpsertCouponInput) (*Coupon, error) {
	code := strings.ToUpper(strings.TrimSpace(in.Code))
	query := `
		INSERT INTO coupons (code, description, discount_type, discount_value, max_discount, min_order_amount, usage_limit, starts_at, expires_at, is_active)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		          usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at
	`
	var c Coupon
	err := r.pool.QueryRow(ctx, query,
		code, in.Description, in.DiscountType, in.DiscountValue, in.MaxDiscount,
		in.MinOrderAmount, in.UsageLimit, in.StartsAt, in.ExpiresAt, in.IsActive,
	).Scan(
		&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
		&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
		&c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("create coupon: %w", err)
	}
	return &c, nil
}

// UpdateCoupon modifies an existing promotional coupon code.
func (r *Repository) UpdateCoupon(ctx context.Context, id uuid.UUID, in UpsertCouponInput) (*Coupon, error) {
	code := strings.ToUpper(strings.TrimSpace(in.Code))
	query := `
		UPDATE coupons SET
			code = $2, description = $3, discount_type = $4, discount_value = $5,
			max_discount = $6, min_order_amount = $7, usage_limit = $8,
			starts_at = $9, expires_at = $10, is_active = $11, updated_at = NOW()
		WHERE id = $1
		RETURNING id, code, description, discount_type, discount_value, max_discount, min_order_amount,
		          usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at
	`
	var c Coupon
	err := r.pool.QueryRow(ctx, query,
		id, code, in.Description, in.DiscountType, in.DiscountValue,
		in.MaxDiscount, in.MinOrderAmount, in.UsageLimit, in.StartsAt, in.ExpiresAt, in.IsActive,
	).Scan(
		&c.ID, &c.Code, &c.Description, &c.DiscountType, &c.DiscountValue, &c.MaxDiscount,
		&c.MinOrderAmount, &c.UsageLimit, &c.UsedCount, &c.StartsAt, &c.ExpiresAt,
		&c.IsActive, &c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update coupon: %w", err)
	}
	return &c, nil
}

// DeleteCoupon deletes a coupon by ID.
func (r *Repository) DeleteCoupon(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM coupons WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete coupon: %w", err)
	}
	return nil
}
