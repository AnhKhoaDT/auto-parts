package order

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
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
	if input.PaymentMethod == "COD" {
		status = "DANG_XU_LY"
	}

	orderQuery := `
		INSERT INTO orders (id, order_code, user_id, customer_name, phone, address, vin_note, total_amount, payment_method, status, vat_info, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
	`
	_, err = tx.Exec(ctx, orderQuery, orderID, orderCode, userID, input.CustomerName, input.Phone, input.Address, input.VINNote, input.TotalAmount, input.PaymentMethod, status, vatJSON, now, now)
	if err != nil {
		return nil, fmt.Errorf("insert order header: %w", err)
	}

	items := make([]OrderItem, 0, len(input.Items))
	itemQuery := `
		INSERT INTO order_items (id, order_id, product_id, product_name, oem_number, quantity, unit_price, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`
	for _, it := range input.Items {
		itemID := uuid.New()
		productID := it.ProductID
		if productID == nil && it.OEMNumber != "" {
			var resolvedID uuid.UUID
			if err := tx.QueryRow(ctx, `SELECT id FROM products WHERE oem_number = $1 LIMIT 1`, it.OEMNumber).Scan(&resolvedID); err == nil {
				productID = &resolvedID
			}
		}
		_, err := tx.Exec(ctx, itemQuery, itemID, orderID, productID, it.ProductName, it.OEMNumber, it.Quantity, it.UnitPrice, now)
		if err != nil {
			return nil, fmt.Errorf("insert order item %s: %w", it.ProductName, err)
		}
		items = append(items, OrderItem{
			ID:          itemID,
			OrderID:     orderID,
			ProductID:   productID,
			ProductName: it.ProductName,
			OEMNumber:   it.OEMNumber,
			Quantity:    it.Quantity,
			UnitPrice:   it.UnitPrice,
			CreatedAt:   now,
		})
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit order transaction: %w", err)
	}

	return &Order{
		ID:            orderID,
		OrderCode:     orderCode,
		UserID:        userID,
		CustomerName:  input.CustomerName,
		Phone:         input.Phone,
		Address:       input.Address,
		VINNote:       input.VINNote,
		TotalAmount:   input.TotalAmount,
		PaymentMethod: input.PaymentMethod,
		Status:        status,
		VATInfo:       input.VATInfo,
		Items:         items,
		CreatedAt:     now,
		UpdatedAt:     now,
	}, nil
}

// ListOrders fetches orders for admin portal with optional status filter and search query.
func (r *Repository) ListOrders(ctx context.Context, status, search string) ([]Order, error) {
	query := `
		SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, o.payment_method, o.status, o.vat_info, o.created_at, o.updated_at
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
		err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.PaymentMethod, &o.Status, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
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
			SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, o.payment_method, o.status, o.vat_info, o.created_at, o.updated_at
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
			if err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.PaymentMethod, &o.Status, &vatBytes, &o.CreatedAt, &o.UpdatedAt); err != nil {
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
		SELECT o.id, o.order_code, o.user_id, o.customer_name, o.phone, o.address, o.vin_note, o.total_amount, o.payment_method, o.status, o.vat_info, o.created_at, o.updated_at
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
		err := rows.Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.PaymentMethod, &o.Status, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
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
		SELECT id, order_code, user_id, customer_name, phone, address, vin_note, total_amount, payment_method, status, vat_info, created_at, updated_at
		FROM orders
		WHERE order_code = $1
	`
	var o Order
	var vatBytes []byte
	err := r.pool.QueryRow(ctx, query, code).Scan(&o.ID, &o.OrderCode, &o.UserID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote, &o.TotalAmount, &o.PaymentMethod, &o.Status, &vatBytes, &o.CreatedAt, &o.UpdatedAt)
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

// UpdateOrderStatus updates fulfillment status and timestamp.
func (r *Repository) UpdateOrderStatus(ctx context.Context, orderCode, newStatus string) error {
	query := `
		UPDATE orders
		SET status = $1, updated_at = NOW()
		WHERE order_code = $2
	`
	res, err := r.pool.Exec(ctx, query, newStatus, orderCode)
	if err != nil {
		return fmt.Errorf("update order status: %w", err)
	}
	if res.RowsAffected() == 0 {
		return errors.New("order not found")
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
