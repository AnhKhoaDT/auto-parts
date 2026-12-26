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
	ErrInvalidOrder        = errors.New("invalid order")
)

// Repository handles database transactions for automotive order processing.
type Repository struct {
	pool       *pgxpool.Pool
	b2bEnabled bool
}

// NewRepository initializes a Repository with database connection pool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// SetB2BWholesaleEnabled controls whether GARAGE accounts receive wholesale pricing and DEBT checkout.
func (r *Repository) SetB2BWholesaleEnabled(enabled bool) {
	r.b2bEnabled = enabled
}

func isGarageEligible(b2bEnabled bool, role string) bool {
	return b2bEnabled && strings.EqualFold(strings.TrimSpace(role), "GARAGE")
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

	// Compute dynamic shipping fee from system_settings.
	var expressFee, standardFee, freeThreshold int64 = 45000, 25000, 1000000
	b2bSwitch := true
	_ = tx.QueryRow(ctx, `SELECT COALESCE(express_shipping_fee, 45000), COALESCE(standard_shipping_fee, 25000), COALESCE(free_ship_threshold, 1000000), COALESCE((feature_flags->>'b2b_garage')::boolean, true) FROM system_settings WHERE id = 'default' LIMIT 1`).Scan(&expressFee, &standardFee, &freeThreshold, &b2bSwitch)

	isGarage := false
	b2bOn := r.b2bEnabled && b2bSwitch
	if b2bOn && userID != nil {
		var role string
		if err := tx.QueryRow(ctx, `SELECT role FROM users WHERE id = $1`, *userID).Scan(&role); err == nil {
			isGarage = isGarageEligible(b2bOn, role)
		}
	}
	// Reserve/decrement tier or product stock atomically; prices always come from the database.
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
		var unitPrice int64
		var name, oem string
		var sellerID uuid.UUID
		if it.TierID != nil {
			var tierProduct uuid.UUID
			var retail, wholesale int64
			var availableStock int
			err := tx.QueryRow(ctx, `SELECT t.product_id, p.seller_id, t.retail_price, t.wholesale_price, t.stock_quantity, p.name, p.oem_number
				FROM product_tiers t JOIN products p ON p.id = t.product_id WHERE t.id = $1 AND p.moderation_status = 'APPROVED' AND p.is_active AND EXISTS (SELECT 1 FROM sellers s WHERE s.id = p.seller_id AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)) FOR UPDATE OF t`, *it.TierID).
				Scan(&tierProduct, &sellerID, &retail, &wholesale, &availableStock, &name, &oem)
			if err != nil {
				return nil, fmt.Errorf("%w: unknown product tier", ErrInvalidOrder)
			}
			if availableStock < it.Quantity {
				return nil, fmt.Errorf("%w: %s", ErrOutOfStock, name)
			}
			if _, err := tx.Exec(ctx,
				`UPDATE product_tiers SET stock_quantity = stock_quantity - $1, reserved_quantity = reserved_quantity + $2, updated_at = NOW() WHERE id = $3`,
				it.Quantity, reservedDelta, *it.TierID); err != nil {
				return nil, fmt.Errorf("reserve tier stock %s: %w", name, err)
			}
			if _, err := tx.Exec(ctx, syncProductStockSQL, *it.TierID); err != nil {
				return nil, fmt.Errorf("sync product stock: %w", err)
			}
			unitPrice, productID = pickPrice(isGarage, retail, wholesale), &tierProduct
		} else if productID != nil {
			var retail, wholesale int64
			var availableStock int
			err := tx.QueryRow(ctx, `SELECT seller_id, retail_price, wholesale_price, stock_quantity, name, oem_number FROM products WHERE id = $1 AND moderation_status = 'APPROVED' AND is_active AND EXISTS (SELECT 1 FROM sellers s WHERE s.id = products.seller_id AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)) FOR UPDATE`, *productID).
				Scan(&sellerID, &retail, &wholesale, &availableStock, &name, &oem)
			if err != nil {
				return nil, fmt.Errorf("%w: unknown product", ErrInvalidOrder)
			}
			if availableStock < it.Quantity {
				return nil, fmt.Errorf("%w: %s", ErrOutOfStock, name)
			}
			if err := reserveProductStock(ctx, tx, *productID, it.Quantity, reservedDelta); err != nil {
				return nil, fmt.Errorf("reserve stock %s: %w", name, err)
			}
			unitPrice = pickPrice(isGarage, retail, wholesale)
		} else {
			return nil, fmt.Errorf("%w: item must reference a product or tier", ErrInvalidOrder)
		}
		subtotal += unitPrice * int64(it.Quantity)
		items = append(items, OrderItem{
			ID:          itemID,
			OrderID:     orderID,
			SellerID:    sellerID,
			ProductID:   productID,
			TierID:      it.TierID,
			ProductName: name,
			OEMNumber:   oem,
			Quantity:    it.Quantity,
			UnitPrice:   unitPrice,
			CreatedAt:   now,
		})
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
	var pickedID uuid.UUID
	var couponSeller *uuid.UUID
	groups := GroupItemsBySeller(items)
	cleanCode := strings.ToUpper(strings.TrimSpace(input.CouponCode))
	if cleanCode != "" {
		sellerIDs := make([]uuid.UUID, len(groups))
		bySeller := make(map[uuid.UUID]int64, len(groups))
		for i, g := range groups {
			sellerIDs[i], bySeller[g.SellerID] = g.SellerID, g.Subtotal
		}
		candidates, err := findCoupons(ctx, tx, cleanCode, sellerIDs, true)
		if err != nil {
			return nil, err
		}
		picked, calcDiscount, err := pickCoupon(candidates, subtotal, bySeller)
		if err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `UPDATE coupons SET used_count = used_count + 1, updated_at = NOW() WHERE id = $1`, picked.coupon.ID); err != nil {
			return nil, fmt.Errorf("increment coupon usage: %w", err)
		}
		discountAmount = calcDiscount
		appliedCoupon = &picked.coupon.Code
		pickedID = picked.coupon.ID
		couponSeller = picked.sellerID
	}

	totalAmount := subtotal - discountAmount
	if totalAmount < 0 {
		totalAmount = 0
	}
	totalAmount += shippingFee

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

	discounts := splitDiscount(groups, discountAmount, couponSeller)

	var parentGroupID *uuid.UUID
	var groupCode string
	var grandTotal int64
	if len(groups) > 1 {
		gid := uuid.New()
		groupCode = "CK-" + orderCode
		parentGroupID = &gid
		for i, g := range groups {
			gShip := int64(0)
			if !isGarage && g.Subtotal < freeThreshold {
				if shippingMethod == "STANDARD" {
					gShip = standardFee
				} else {
					gShip = expressFee
				}
			}
			gt := g.Subtotal - discounts[i]
			if gt < 0 {
				gt = 0
			}
			grandTotal += gt + gShip
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO checkout_groups (id, group_code, user_id, total_amount, payment_method, status, created_at, updated_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		`, gid, groupCode, userID, grandTotal, input.PaymentMethod, status, now, now); err != nil {
			return nil, fmt.Errorf("insert checkout group: %w", err)
		}
	}

	creatorActor := "ADMIN"
	if userID != nil {
		creatorActor = "USER"
	}

	orderQuery := `
		INSERT INTO orders (
			id, order_code, parent_order_id, seller_id, user_id, garage_id,
			customer_name, phone, address, vin_note, total_amount, shipping_method,
			shipping_fee, discount_amount, coupon_code, commission_rate, commission_amount,
			payment_flow, payment_method, status, payment_expires_at, vat_info, created_at, updated_at,
			coupon_id, platform_subsidy, idempotency_key
		) VALUES (
			$1, $2, $3, $4, $5, $6,
			$7, $8, $9, $10, $11, $12,
			$13, $14, $15, $16, $17,
			'DIRECT_SELLER', $18, $19, $20, $21, $22, $23, $24, $25, $26
		)
	`
	itemQuery := `
		INSERT INTO order_items (id, order_id, seller_id, product_id, tier_id, product_name, oem_number, quantity, unit_price, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`

	subOrders := make([]Order, 0, len(groups))
	for idx, g := range groups {
		subID := orderID
		subCode := orderCode
		if len(groups) > 1 {
			if idx > 0 {
				subID = uuid.New()
			}
			subCode = fmt.Sprintf("%s-%d", orderCode, idx+1)
		}

		subShip := shippingFee
		if len(groups) > 1 {
			subShip = 0
			if !isGarage && g.Subtotal < freeThreshold {
				if shippingMethod == "STANDARD" {
					subShip = standardFee
				} else {
					subShip = expressFee
				}
			}
		}
		subDisc := discounts[idx]
		subCoupon := appliedCoupon
		if couponSeller != nil && *couponSeller != g.SellerID {
			subCoupon = nil
		}
		subTotal := g.Subtotal - subDisc
		if subTotal < 0 {
			subTotal = 0
		}
		subTotal += subShip

		subsidy, commissionBase := splitFunding(g.Subtotal, subDisc, couponSeller == nil)
		var couponID *uuid.UUID
		if subCoupon != nil && subDisc > 0 {
			couponID = &pickedID
		}
		var idemKey *string
		if idx == 0 && userID != nil && input.IdempotencyKey != "" {
			idemKey = &input.IdempotencyKey
		}

		payee, err := loadPayee(ctx, tx, g.SellerID)
		if err != nil {
			return nil, err
		}
		var policy FeePolicy
		var holdRate *float64
		var holdUntil *time.Time
		if err := tx.QueryRow(ctx, `
			SELECT s.is_platform_owned, s.fee_mode, s.commission_rate, s.free_until,
				f.fee_mode, f.default_commission_rate, f.free_from, f.free_until, s.commission_hold_rate, s.commission_hold_until
			FROM sellers s CROSS JOIN platform_fee_settings f
			WHERE s.id = $1 AND f.id = 'default'
		`, g.SellerID).Scan(&policy.PlatformOwned, &policy.SellerMode, &policy.SellerRate, &policy.SellerFreeUntil,
			&policy.DefaultMode, &policy.DefaultRate, &policy.FreeFrom, &policy.FreeUntil, &holdRate, &holdUntil); err != nil {
			return nil, fmt.Errorf("load seller fee policy: %w", err)
		}
		commRate := ChargedRate(now, policy, holdRate, holdUntil)
		commAmt := ComputeCommission(commissionBase, commRate)

		if _, err := tx.Exec(
			ctx, orderQuery,
			subID, subCode, parentGroupID, g.SellerID, userID, garageID,
			input.CustomerName, input.Phone, input.Address, input.VINNote, subTotal, shippingMethod,
			subShip, subDisc, subCoupon, commRate, commAmt,
			input.PaymentMethod, status, paymentExpiresAt, vatJSON, now, now,
			couponID, subsidy, idemKey,
		); err != nil {
			return nil, fmt.Errorf("insert order header: %w", err)
		}

		subItems := make([]OrderItem, 0, len(g.Items))
		for _, it := range g.Items {
			it.OrderID = subID
			if _, err := tx.Exec(ctx, itemQuery, it.ID, subID, it.SellerID, it.ProductID, it.TierID, it.ProductName, it.OEMNumber, it.Quantity, it.UnitPrice, now); err != nil {
				return nil, fmt.Errorf("insert order item %s: %w", it.ProductName, err)
			}
			subItems = append(subItems, it)
		}

		if _, err := tx.Exec(
			ctx,
			`INSERT INTO order_status_history (order_id, status, note, actor, created_at) VALUES ($1, $2, '', $3, $4)`,
			subID, status, creatorActor, now,
		); err != nil {
			return nil, fmt.Errorf("insert order history: %w", err)
		}

		subOrders = append(subOrders, Order{
			ID:               subID,
			OrderCode:        subCode,
			ParentOrderID:    parentGroupID,
			SellerID:         g.SellerID,
			CommissionRate:   commRate,
			CommissionAmount: commAmt,
			PaymentFlow:      "DIRECT_SELLER",
			ShopName:         payee.ShopName,
			BankCode:         payee.BankCode,
			BankName:         payee.BankName,
			BankAccountNo:    payee.AccountNo,
			BankAccountName:  payee.AccountName,
			UserID:           userID,
			CustomerName:     input.CustomerName,
			Phone:            input.Phone,
			Address:          input.Address,
			VINNote:          input.VINNote,
			TotalAmount:      subTotal,
			ShippingMethod:   shippingMethod,
			ShippingFee:      subShip,
			DiscountAmount:   subDisc,
			CouponCode:       subCoupon,
			PaymentMethod:    input.PaymentMethod,
			Status:           status,
			PaymentExpiresAt: paymentExpiresAt,
			PlatformSubsidy:  subsidy,
			VATInfo:          input.VATInfo,
			Items:            subItems,
			CreatedAt:        now,
			UpdatedAt:        now,
		})
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit order transaction: %w", err)
	}

	result := subOrders[0]
	if len(subOrders) > 1 {
		result.GroupCode = groupCode
		result.GroupTotalAmount = grandTotal
		result.SubOrders = subOrders
	}
	return &result, nil
}

// ListOrders fetches orders for admin portal with optional status filter and search query.
func (r *Repository) ListOrders(ctx context.Context, status, search string) ([]Order, error) {
	query := `
		SELECT ` + orderCols + `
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
		err := scanOrder(rows, &o, &vatBytes)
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
			SELECT ` + orderCols + `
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
			if err := scanOrder(rows, &o, &vatBytes); err != nil {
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
		SELECT ` + orderCols + `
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
		err := scanOrder(rows, &o, &vatBytes)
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
		SELECT ` + orderCols + `
		FROM orders
		WHERE order_code = $1
	`
	var o Order
	var vatBytes []byte
	err := scanOrder(r.pool.QueryRow(ctx, query, code), &o, &vatBytes)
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

	history, err := r.loadOrderHistory(ctx, o.ID)
	if err != nil {
		return nil, err
	}
	o.History = history

	payee, err := loadPayee(ctx, r.pool, o.SellerID)
	if err != nil {
		return nil, err
	}
	o.ShopName, o.BankCode, o.BankName = payee.ShopName, payee.BankCode, payee.BankName
	o.BankAccountNo, o.BankAccountName = payee.AccountNo, payee.AccountName

	return &o, nil
}

func (r *Repository) loadOrderHistory(ctx context.Context, orderID uuid.UUID) ([]OrderHistoryEntry, error) {
	rows, err := r.pool.Query(
		ctx,
		`SELECT id, order_id, status, note, actor, created_at
		 FROM order_status_history
		 WHERE order_id = $1
		 ORDER BY created_at DESC`,
		orderID,
	)
	if err != nil {
		return nil, fmt.Errorf("load order history: %w", err)
	}
	defer rows.Close()

	entries := make([]OrderHistoryEntry, 0)
	for rows.Next() {
		var h OrderHistoryEntry
		if err := rows.Scan(&h.ID, &h.OrderID, &h.Status, &h.Note, &h.Actor, &h.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan order history: %w", err)
		}
		entries = append(entries, h)
	}
	return entries, nil
}

// UpdateOrderDetails updates editable customer and shipping details on an existing order.
func (r *Repository) UpdateOrderDetails(ctx context.Context, orderCode string, in UpdateOrderInput) error {
	var orderID uuid.UUID
	var status string
	if err := r.pool.QueryRow(
		ctx,
		`UPDATE orders
		 SET customer_name = $2, phone = $3, address = $4, vin_note = $5, updated_at = NOW()
		 WHERE order_code = $1
		 RETURNING id, status`,
		orderCode, in.CustomerName, in.Phone, in.Address, in.VINNote,
	).Scan(&orderID, &status); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrOrderNotFound
		}
		return fmt.Errorf("update order details: %w", err)
	}
	if _, err := r.pool.Exec(
		ctx,
		`INSERT INTO order_status_history (order_id, status, note, actor) VALUES ($1, $2, 'DETAILS_UPDATED', 'ADMIN')`,
		orderID, status,
	); err != nil {
		return fmt.Errorf("record detail update history: %w", err)
	}
	return nil
}

// DeleteCancelledOrder removes an order only when its status is DA_HUY.
func (r *Repository) DeleteCancelledOrder(ctx context.Context, orderCode string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete order tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var orderID uuid.UUID
	var status string
	if err := tx.QueryRow(
		ctx,
		`SELECT id, status FROM orders WHERE order_code = $1 FOR UPDATE`,
		orderCode,
	).Scan(&orderID, &status); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrOrderNotFound
		}
		return fmt.Errorf("lock order for delete: %w", err)
	}
	if status != "DA_HUY" {
		return ErrOrderNotCancelled
	}
	if _, err := tx.Exec(ctx, `DELETE FROM order_items WHERE order_id = $1`, orderID); err != nil {
		return fmt.Errorf("delete order items: %w", err)
	}
	if _, err := tx.Exec(ctx, `DELETE FROM orders WHERE id = $1`, orderID); err != nil {
		return fmt.Errorf("delete order: %w", err)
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
			if _, err := tx.Exec(ctx, syncProductStockSQL, *a.tierID); err != nil {
				return fmt.Errorf("sync product stock: %w", err)
			}
		} else if a.productID != nil {
			if err := releaseProductStock(ctx, tx, *a.productID, restoreStock, releaseReserved); err != nil {
				return fmt.Errorf("reconcile product stock: %w", err)
			}
		}
	}
	return nil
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
	if days <= 0 || days > 365 {
		days = 7
	}

	var (
		total, pending, dispatching, completed, cancelled int
		revenue, b2bRevenue                               int64
		onTimeRate, fitmentAcc                            float64
		metricsErr, metricsErr2                           error
		chart                                             []DailyRevenueItem
		catShares                                         []CategoryShareItem
		recent                                            []Order
		wg                                                sync.WaitGroup
	)

	wg.Add(5)

	// 1. Order summary counts & revenue
	go func() {
		defer wg.Done()
		query := `
			SELECT 
				COUNT(*) AS total,
				COUNT(*) FILTER (WHERE status = 'CHO_THANH_TOAN' OR status = 'DANG_XU_LY') AS pending,
				COUNT(*) FILTER (WHERE status = 'DANG_GIAO_2H') AS dispatching,
				COUNT(*) FILTER (WHERE status = 'HOAN_THANH') AS completed,
				COUNT(*) FILTER (WHERE status = 'DA_HUY') AS cancelled,
				COALESCE(SUM(total_amount + platform_subsidy) FILTER (WHERE status = 'HOAN_THANH'), 0) AS revenue,
				COALESCE(SUM(total_amount + platform_subsidy) FILTER (WHERE status = 'HOAN_THANH' AND (garage_id IS NOT NULL OR payment_method = 'DEBT')), 0) AS b2b_revenue
			FROM orders
		`
		if err := r.pool.QueryRow(ctx, query).Scan(&total, &pending, &dispatching, &completed, &cancelled, &revenue, &b2bRevenue); err != nil {
			metricsErr = fmt.Errorf("query admin metrics: %w", err)
		}
	}()

	// 2. Dynamic revenue chart for N days
	go func() {
		defer wg.Done()
		chartQuery := `
			SELECT 
				TO_CHAR(d, 'DD/MM') AS date_label,
				TO_CHAR(d, 'YYYY-MM-DD') AS iso_date,
				COALESCE(SUM(o.total_amount + o.platform_subsidy) FILTER (WHERE o.status = 'HOAN_THANH'), 0) AS daily_rev,
				COUNT(o.id) AS daily_orders
			FROM generate_series((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - (($1::int - 1) * INTERVAL '1 day'), (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '1 day'::interval) d
			LEFT JOIN orders o ON DATE(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = DATE(d) AND o.status != 'DA_HUY'
			GROUP BY d
			ORDER BY d ASC
		`
		chartRows, err := r.pool.Query(ctx, chartQuery, days)
		if err == nil {
			defer chartRows.Close()
			for chartRows.Next() {
				var item DailyRevenueItem
				if err := chartRows.Scan(&item.DateLabel, &item.ISODate, &item.Revenue, &item.OrderCount); err == nil {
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
				COALESCE(SUM(CASE WHEN o.status = 'HOAN_THANH' THEN oi.quantity * oi.unit_price ELSE 0 END), 0) AS cat_revenue,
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
					pct = int((tc.rev*100 + totalCatRev/2) / totalCatRev)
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
		res, err := r.ListOrdersPaginated(ctx, "", "", 1, 10)
		if err != nil {
			recent = []Order{}
			return
		}
		recent = res.Orders
	}()

	// 5. Fitment accuracy and on-time delivery, both derived from order rows.
	go func() {
		defer wg.Done()
		// An order fits when every item has a compatibility row for the vehicle named in its VIN note.
		if err := r.pool.QueryRow(ctx, `
			SELECT COALESCE(100.0 * COUNT(*) FILTER (WHERE ok) / NULLIF(COUNT(*), 0), 0) FROM (
				SELECT o.id, NOT EXISTS (
					SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND NOT EXISTS (
						SELECT 1 FROM product_vehicle_compatibilities c JOIN vehicles v ON v.id = c.vehicle_id
						WHERE c.product_id = oi.product_id AND o.vin_note ILIKE v.make || ' ' || v.model || '%')) AS ok
				FROM orders o WHERE o.status <> 'DA_HUY' AND o.vin_note <> ''
			) t`).Scan(&fitmentAcc); err != nil {
			metricsErr2 = fmt.Errorf("query fitment accuracy: %w", err)
		}
		// On-time means delivered within 2 hours of the DANG_GIAO_2H handover in status history.
		if err := r.pool.QueryRow(ctx, `
			SELECT COALESCE(100.0 * COUNT(*) FILTER (WHERE d.created_at - g.created_at <= INTERVAL '2 hours') / NULLIF(COUNT(*), 0), 0)
			FROM orders o
			JOIN order_status_history g ON g.order_id = o.id AND g.status = 'DANG_GIAO_2H'
			JOIN order_status_history d ON d.order_id = o.id AND d.status = 'HOAN_THANH'
			WHERE o.status = 'HOAN_THANH'`).Scan(&onTimeRate); err != nil {
			metricsErr2 = fmt.Errorf("query on-time rate: %w", err)
		}
	}()
	wg.Wait()

	if metricsErr != nil {
		return nil, metricsErr
	}
	if metricsErr2 != nil {
		return nil, metricsErr2
	}

	b2bPercent := 0.0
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
		OnTimeDeliveryRate:     onTimeRate,
		FitmentAccuracy:        fitmentAcc,
		RecentOrders:           recent,
		RevenueChart:           chart,
		CategoryShares:         catShares,
	}, nil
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

// ValidateCoupon previews a code; shop vouchers are priced from the database, not the client.
func (r *Repository) ValidateCoupon(ctx context.Context, code string, subtotal int64, items []CreateOrderItemInput) (*ValidateCouponResult, error) {
	bySeller := make(map[uuid.UUID]int64)
	sellerIDs := make([]uuid.UUID, 0, len(items))
	for _, it := range items {
		var sellerID uuid.UUID
		var price int64
		err := r.pool.QueryRow(ctx, `
			SELECT p.seller_id, COALESCE(t.retail_price, p.retail_price)
			FROM products p
			LEFT JOIN product_tiers t ON t.product_id = p.id AND t.id = $2
			WHERE p.id = $1 OR p.id = (SELECT product_id FROM product_tiers WHERE id = $2)
		`, it.ProductID, it.TierID).Scan(&sellerID, &price)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("price coupon item: %w", err)
		}
		if _, seen := bySeller[sellerID]; !seen {
			sellerIDs = append(sellerIDs, sellerID)
		}
		bySeller[sellerID] += price * int64(it.Quantity)
	}
	candidates, err := findCoupons(ctx, r.pool, code, sellerIDs, false)
	if err != nil {
		return nil, err
	}
	if len(candidates) == 0 {
		return &ValidateCouponResult{Valid: false, Message: "Mã giảm giá không tồn tại"}, nil
	}
	picked, discount, ruleErr := pickCoupon(candidates, subtotal, bySeller)
	if ruleErr != nil {
		return &ValidateCouponResult{Valid: false, Message: ruleErr.Error()}, nil
	}
	return &ValidateCouponResult{Valid: true, DiscountAmount: discount, Coupon: &picked.coupon}, nil
}

// ListCoupons returns all coupons (or only active/available ones when activeOnly is true).
func (r *Repository) ListCoupons(ctx context.Context, activeOnly bool) ([]Coupon, error) {
	// Shop codes are masked so a leaked admin screen cannot be used to spend a shop's voucher.
	query := `
		SELECT id, CASE WHEN seller_id IS NULL THEN code ELSE LEFT(code, 2) || '****' END, description, discount_type, discount_value, max_discount, min_order_amount,
		       usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at,
		       COALESCE((SELECT shop_name FROM sellers s WHERE s.id = coupons.seller_id), '')
		FROM coupons
		WHERE ($1 = FALSE OR seller_id IS NULL)
		  AND ($1 = FALSE OR (is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW()) AND (usage_limit = 0 OR used_count < usage_limit)))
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
			&c.IsActive, &c.CreatedAt, &c.UpdatedAt, &c.ShopName,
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
		WHERE id = $1 AND seller_id IS NULL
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
	tag, err := r.pool.Exec(ctx, `DELETE FROM coupons WHERE id = $1 AND seller_id IS NULL`, id)
	if err != nil {
		return fmt.Errorf("delete coupon: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrCouponNotFound
	}
	return nil
}

func pickPrice(isGarage bool, retail, wholesale int64) int64 {
	if isGarage && wholesale > 0 {
		return wholesale
	}
	return retail
}

// reserveProductStock takes qty for a line without a tier from the product's tiers
// (largest first), so products.stock_quantity stays equal to the tier sum.
func reserveProductStock(ctx context.Context, tx pgx.Tx, productID uuid.UUID, qty, reservedDelta int) error {
	rows, err := tx.Query(ctx, `SELECT id, stock_quantity FROM product_tiers WHERE product_id = $1 ORDER BY stock_quantity DESC, id FOR UPDATE`, productID)
	if err != nil {
		return err
	}
	type tierStock struct {
		id    uuid.UUID
		stock int
	}
	var tiers []tierStock
	for rows.Next() {
		var t tierStock
		if err := rows.Scan(&t.id, &t.stock); err != nil {
			rows.Close()
			return err
		}
		tiers = append(tiers, t)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	if len(tiers) == 0 {
		_, err := tx.Exec(ctx,
			`UPDATE products SET stock_quantity = stock_quantity - $1, reserved_quantity = reserved_quantity + $2, updated_at = NOW() WHERE id = $3`,
			qty, reservedDelta, productID)
		return err
	}
	left := qty
	for _, t := range tiers {
		if left == 0 {
			break
		}
		take := min(left, t.stock)
		if take <= 0 {
			continue
		}
		if _, err := tx.Exec(ctx, `UPDATE product_tiers SET stock_quantity = stock_quantity - $1, updated_at = NOW() WHERE id = $2`, take, t.id); err != nil {
			return err
		}
		left -= take
	}
	if left > 0 {
		return fmt.Errorf("%w: tier stock lower than product stock", ErrOutOfStock)
	}
	_, err = tx.Exec(ctx, `UPDATE products SET reserved_quantity = reserved_quantity + $1 WHERE id = $2`, reservedDelta, productID)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, syncProductStockSQL, tiers[0].id)
	return err
}

// releaseProductStock reverses reserveProductStock; restored units go back to the
// product's largest-stock tier.
func releaseProductStock(ctx context.Context, tx pgx.Tx, productID uuid.UUID, restore, releaseReserved int) error {
	var tierID uuid.UUID
	err := tx.QueryRow(ctx, `SELECT id FROM product_tiers WHERE product_id = $1 ORDER BY stock_quantity DESC, id LIMIT 1`, productID).Scan(&tierID)
	if errors.Is(err, pgx.ErrNoRows) {
		_, err = tx.Exec(ctx,
			`UPDATE products SET stock_quantity = stock_quantity + $1, reserved_quantity = GREATEST(0, reserved_quantity - $2), updated_at = NOW() WHERE id = $3`,
			restore, releaseReserved, productID)
		return err
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE product_tiers SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2`, restore, tierID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE products SET reserved_quantity = GREATEST(0, reserved_quantity - $1) WHERE id = $2`, releaseReserved, productID); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, syncProductStockSQL, tierID)
	return err
}

// syncProductStockSQL keeps products.stock_quantity equal to the sum of its tiers ($1 is a tier id).
const syncProductStockSQL = `
	UPDATE products SET stock_quantity = (SELECT COALESCE(SUM(stock_quantity), 0) FROM product_tiers WHERE product_id = products.id), updated_at = NOW()
	WHERE id = (SELECT product_id FROM product_tiers WHERE id = $1)`
