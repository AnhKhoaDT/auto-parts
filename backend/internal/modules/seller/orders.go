package seller

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// OrderFilter narrows a shop's order list; dates are Vietnam calendar days.
type OrderFilter struct {
	Status, Search, From, To string
	Page, Limit              int
}

// SellerOrderItem is one line a shop has to pick and pack.
type SellerOrderItem struct {
	Name      string `json:"name"`
	OEM       string `json:"oem"`
	Quantity  int    `json:"quantity"`
	UnitPrice int64  `json:"price"`
}

// SellerOrderPage is one page of a shop's orders.
type SellerOrderPage struct {
	Items []SellerOrder `json:"items"`
	Total int           `json:"total"`
	Page  int           `json:"page"`
	Limit int           `json:"limit"`
}

// SellerOrderSummary holds shop totals; money counts completed orders only.
type SellerOrderSummary struct {
	Total      int   `json:"total"`
	Pending    int   `json:"pending"`
	Revenue    int64 `json:"revenue"`
	Commission int64 `json:"commission"`
}

func (f *OrderFilter) normalize() error {
	f.Status = strings.ToUpper(strings.TrimSpace(f.Status))
	f.Search = strings.TrimSpace(f.Search)
	for _, d := range []string{f.From, f.To} {
		if d == "" {
			continue
		}
		if _, err := time.Parse(time.DateOnly, d); err != nil {
			return fmt.Errorf("%w: dates must be YYYY-MM-DD", ErrInvalidInput)
		}
	}
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit < 1 || f.Limit > 100 {
		f.Limit = 20
	}
	return nil
}

const sellerOrderCols = `id, order_code, seller_id, customer_name, phone, address, vin_note,
	COALESCE(shipping_method, 'EXPRESS'), total_amount, COALESCE(shipping_fee, 0), COALESCE(discount_amount, 0),
	platform_subsidy, commission_amount, payment_method, status, transfer_reported_at, created_at, updated_at`

func scanSellerOrder(row pgx.CollectableRow) (SellerOrder, error) {
	o := SellerOrder{Items: []SellerOrderItem{}}
	err := row.Scan(&o.ID, &o.OrderCode, &o.SellerID, &o.CustomerName, &o.Phone, &o.Address, &o.VINNote,
		&o.ShippingMethod, &o.TotalAmount, &o.ShippingFee, &o.DiscountAmount,
		&o.PlatformSubsidy, &o.CommissionAmount, &o.PaymentMethod, &o.Status, &o.TransferredAt, &o.CreatedAt, &o.UpdatedAt)
	return o, err
}

const sellerOrderWhere = ` FROM orders WHERE seller_id = $1
	AND ($2 = '' OR status = $2)
	AND ($3 = '' OR order_code ILIKE '%' || $3 || '%' OR customer_name ILIKE '%' || $3 || '%' OR phone ILIKE '%' || $3 || '%')
	AND ($4 = '' OR created_at >= (NULLIF($4, '')::date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
	AND ($5 = '' OR created_at < (NULLIF($5, '')::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`

// ListSellerOrders returns one page of the shop's orders with their lines.
func (r *Repository) ListSellerOrders(ctx context.Context, sellerID uuid.UUID, f OrderFilter) (*SellerOrderPage, error) {
	out := &SellerOrderPage{Page: f.Page, Limit: f.Limit}
	args := []any{sellerID, f.Status, f.Search, f.From, f.To}
	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*)`+sellerOrderWhere, args...).Scan(&out.Total); err != nil {
		return nil, fmt.Errorf("count seller orders: %w", err)
	}
	rows, err := r.pool.Query(ctx, `SELECT `+sellerOrderCols+sellerOrderWhere+` ORDER BY created_at DESC LIMIT $6 OFFSET $7`,
		append(args, f.Limit, (f.Page-1)*f.Limit)...)
	if err != nil {
		return nil, fmt.Errorf("list seller orders: %w", err)
	}
	if out.Items, err = pgx.CollectRows(rows, scanSellerOrder); err != nil {
		return nil, fmt.Errorf("scan seller orders: %w", err)
	}
	return out, r.attachItems(ctx, out.Items)
}

// GetSellerOrderByCode fetches a single order strictly scoped by seller_id.
func (r *Repository) GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	rows, err := r.pool.Query(ctx, `SELECT `+sellerOrderCols+` FROM orders WHERE order_code = $1 AND seller_id = $2`, code, sellerID)
	if err != nil {
		return nil, fmt.Errorf("get seller order: %w", err)
	}
	o, err := pgx.CollectExactlyOneRow(rows, scanSellerOrder)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("scan seller order: %w", err)
	}
	one := []SellerOrder{o}
	return &one[0], r.attachItems(ctx, one)
}

func (r *Repository) attachItems(ctx context.Context, orders []SellerOrder) error {
	ids := make([]uuid.UUID, len(orders))
	byID := make(map[uuid.UUID]int, len(orders))
	for i := range orders {
		ids[i], byID[orders[i].ID] = orders[i].ID, i
	}
	rows, err := r.pool.Query(ctx, `SELECT order_id, product_name, COALESCE(oem_number, ''), quantity, unit_price
		FROM order_items WHERE order_id = ANY($1) ORDER BY created_at, id`, ids)
	if err != nil {
		return fmt.Errorf("list seller order items: %w", err)
	}
	var id uuid.UUID
	var it SellerOrderItem
	_, err = pgx.ForEachRow(rows, []any{&id, &it.Name, &it.OEM, &it.Quantity, &it.UnitPrice}, func() error {
		orders[byID[id]].Items = append(orders[byID[id]].Items, it)
		return nil
	})
	if err != nil {
		return fmt.Errorf("scan seller order items: %w", err)
	}
	return nil
}

// SellerOrderSummary counts the shop's orders; revenue includes platform-funded discounts.
func (r *Repository) SellerOrderSummary(ctx context.Context, sellerID uuid.UUID) (*SellerOrderSummary, error) {
	var s SellerOrderSummary
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*),
			COUNT(*) FILTER (WHERE status IN ('CHO_THANH_TOAN', 'DANG_XU_LY')),
			COALESCE(SUM(total_amount + platform_subsidy) FILTER (WHERE status = 'HOAN_THANH'), 0),
			COALESCE(SUM(commission_amount) FILTER (WHERE status = 'HOAN_THANH'), 0)
		FROM orders WHERE seller_id = $1`, sellerID).Scan(&s.Total, &s.Pending, &s.Revenue, &s.Commission)
	if err != nil {
		return nil, fmt.Errorf("summarize seller orders: %w", err)
	}
	return &s, nil
}

// ListOrders returns a filtered page of the shop's orders.
func (s *Service) ListOrders(ctx context.Context, sellerID uuid.UUID, f OrderFilter) (*SellerOrderPage, error) {
	if err := f.normalize(); err != nil {
		return nil, err
	}
	return s.repo.ListSellerOrders(ctx, sellerID, f)
}

// GetOrderByCode returns one of the shop's orders.
func (s *Service) GetOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	return s.repo.GetSellerOrderByCode(ctx, sellerID, code)
}

// OrderSummary returns the shop's order counters and completed money.
func (s *Service) OrderSummary(ctx context.Context, sellerID uuid.UUID) (*SellerOrderSummary, error) {
	return s.repo.SellerOrderSummary(ctx, sellerID)
}

// OrderTransition changes the status of a shop's order inside the order module.
type OrderTransition func(ctx context.Context, sellerID uuid.UUID, code, status, reason string) error

// SetOrderTransition wires the order module's status change.
func (s *Service) SetOrderTransition(t OrderTransition) { s.transition = t }

// UpdateOrderStatus moves the shop's order; cancelling needs a reason.
func (s *Service) UpdateOrderStatus(ctx context.Context, sellerID uuid.UUID, code, status, reason string) (*SellerOrder, error) {
	status = strings.ToUpper(strings.TrimSpace(status))
	reason = strings.TrimSpace(reason)
	if status == "DA_HUY" && (reason == "" || len([]rune(reason)) > 300) {
		return nil, fmt.Errorf("%w: a cancel reason of up to 300 characters is required", ErrInvalidInput)
	}
	if err := s.transition(ctx, sellerID, code, status, reason); err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.auditOrderStatus(ctx, sellerID, code, status, reason)
	}
	return s.repo.GetSellerOrderByCode(ctx, sellerID, code)
}

// ListOrders serves the shop's filtered order list.
func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.service.ListOrders(r.Context(), sellerID, OrderFilter{
		Status: q.Get("status"), Search: q.Get("search"), From: q.Get("from"), To: q.Get("to"), Page: page, Limit: limit,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// OrderSummary serves dashboard and badge totals.
func (h *Handler) OrderSummary(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	res, err := h.service.OrderSummary(r.Context(), sellerID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
