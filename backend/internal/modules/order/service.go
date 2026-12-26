package order

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"autoparts-backend/internal/modules/audit"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	ErrEmptyCustomerInfo = errors.New("customer name, phone and address are required")
	ErrEmptyItems        = errors.New("order must contain at least one item")
	ErrInvalidStatus     = errors.New("invalid order fulfillment status")
	ErrInvalidTransition = errors.New("order status cannot move backwards or leave a final state")
	ErrOrderNotFound     = errors.New("order not found")
	ErrOrderNotCancelled = errors.New("only cancelled orders can be deleted")
)

var allowedTransitions = map[string]map[string]bool{
	"CHO_THANH_TOAN": {"DANG_XU_LY": true, "DA_HUY": true},
	"DANG_XU_LY":     {"DANG_GIAO_2H": true, "DA_HUY": true},
	"DANG_GIAO_2H":   {"HOAN_THANH": true, "DA_HUY": true},
}

var validStatuses = map[string]bool{
	"CHO_THANH_TOAN": true,
	"DANG_XU_LY":     true,
	"DANG_GIAO_2H":   true,
	"HOAN_THANH":     true,
	"DA_HUY":         true,
}

// Cache defines Redis key-value caching contract for order operations.
type Cache interface {
	GetJSON(ctx context.Context, key string, dest interface{}) (bool, error)
	SetJSON(ctx context.Context, key string, val interface{}, ttl time.Duration) error
	Del(ctx context.Context, keys ...string) error
	FlushPattern(ctx context.Context, pattern string) error
}

// OrderCreatedHook notifies downstream modules when an authenticated user places an order.
type OrderCreatedHook func(ctx context.Context, userID uuid.UUID, o *Order)

// OrderCancelledHook notifies downstream modules when an order is cancelled.
type OrderCancelledHook func(ctx context.Context, orderID uuid.UUID)

// Service coordinates business logic for checkout, status transitions, and garage orders.
type Service struct {
	repo             *Repository
	cache            Cache
	audit            *audit.Service
	onOrderCreated   OrderCreatedHook
	onOrderCancelled OrderCancelledHook
	onOrderCompleted OrderCancelledHook
	onStatusChanged  func(ctx context.Context, code, actor string)
	onTransfer       func(ctx context.Context, code string)
}

// SetOrderCompletedHook registers a callback invoked after an order is completed.
func (s *Service) SetOrderCompletedHook(hook func(ctx context.Context, orderID uuid.UUID)) {
	s.onOrderCompleted = hook
}

// SetTransferReportedHook registers a callback invoked when a buyer reports a bank transfer.
func (s *Service) SetTransferReportedHook(hook func(ctx context.Context, code string)) {
	s.onTransfer = hook
}

// SetStatusChangedHook registers a callback invoked after an order changes status.
func (s *Service) SetStatusChangedHook(hook func(ctx context.Context, code, actor string)) {
	s.onStatusChanged = hook
}

// SetOrderCreatedHook registers a callback invoked after an order is persisted.
func (s *Service) SetOrderCreatedHook(hook OrderCreatedHook) {
	s.onOrderCreated = hook
}

// SetOrderCancelledHook registers a callback invoked after an order is cancelled.
func (s *Service) SetOrderCancelledHook(hook OrderCancelledHook) {
	s.onOrderCancelled = hook
}

// NewService instantiates order domain service with repository, cache, and optional audit service.
func NewService(repo *Repository, cache Cache, auditSvc ...*audit.Service) *Service {
	var a *audit.Service
	if len(auditSvc) > 0 {
		a = auditSvc[0]
	}
	return &Service{repo: repo, cache: cache, audit: a}
}

// CreateOrder validates line items and assigns unique human-readable code.
func (s *Service) CreateOrder(ctx context.Context, input CreateOrderInput, userID *uuid.UUID) (*Order, error) {
	if err := normalizeOrderInput(&input); err != nil {
		return nil, err
	}

	if len(input.IdempotencyKey) > 64 {
		return nil, fmt.Errorf("%w: idempotency key is too long", ErrInvalidOrder)
	}
	idempotent := userID != nil && input.IdempotencyKey != ""
	if idempotent {
		if prior, err := s.repo.CheckoutByIdempotencyKey(ctx, *userID, input.IdempotencyKey); err != nil || prior != nil {
			return prior, err
		}
	}

	// A code clash rolls the insert back and retries with a new code.
	var order *Order
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		var orderCode string
		orderCode, err = s.generateOrderCode()
		if err != nil {
			return nil, fmt.Errorf("generate code: %w", err)
		}
		order, err = s.repo.CreateOrder(ctx, input, userID, orderCode)
		if !isOrderCodeClash(err) {
			break
		}
	}
	var pgErr *pgconn.PgError
	if idempotent && errors.As(err, &pgErr) && pgErr.ConstraintName == "uq_orders_user_idempotency" {
		return s.repo.CheckoutByIdempotencyKey(ctx, *userID, input.IdempotencyKey)
	}
	if err == nil {
		if s.cache != nil {
			_ = s.cache.FlushPattern(ctx, "admin:metrics:overview:*")
			_ = s.cache.FlushPattern(ctx, "catalog:product:*")
			_ = s.cache.Del(ctx, "catalog:home:overview")
			_ = s.cache.FlushPattern(ctx, "etag:*")
		}
		if s.onOrderCreated != nil {
			uid := uuid.Nil
			if userID != nil {
				uid = *userID
			}
			if len(order.SubOrders) > 0 {
				for i := range order.SubOrders {
					s.onOrderCreated(ctx, uid, &order.SubOrders[i])
				}
			} else {
				s.onOrderCreated(ctx, uid, order)
			}
		}
	}
	return order, err
}

// ListAdminOrders returns order list for operations with search and filter.
func (s *Service) ListAdminOrders(ctx context.Context, status, search string) ([]Order, error) {
	return s.repo.ListOrders(ctx, status, search)
}

// ListAdminOrdersPaginated returns paginated orders (50/page) for admin portal.
func (s *Service) ListAdminOrdersPaginated(ctx context.Context, status, search string, page, limit int) (*PaginatedOrders, error) {
	return s.repo.ListOrdersPaginated(ctx, status, search, page, limit)
}

// ListUserOrders returns order history for an authenticated user.
func (s *Service) ListUserOrders(ctx context.Context, userID uuid.UUID) ([]Order, error) {
	return s.repo.ListUserOrders(ctx, userID)
}

// GetOrderByCode fetches order details for tracking or printable packing slip.
func (s *Service) GetOrderByCode(ctx context.Context, code string) (*Order, error) {
	o, err := s.repo.GetOrderByCode(ctx, code)
	if err != nil {
		return nil, err
	}
	if o == nil {
		return nil, ErrOrderNotFound
	}
	return o, nil
}

// UpdateOrderStatus is the admin's status change.
func (s *Service) UpdateOrderStatus(ctx context.Context, code, newStatus string) error {
	return s.Transition(ctx, Transition{Code: code, Status: newStatus, Actor: "ADMIN"})
}

// Transition is the single path for every status change and runs its follow-up effects.
func (s *Service) Transition(ctx context.Context, t Transition) error {
	if !validStatuses[t.Status] {
		return ErrInvalidStatus
	}
	orderID, changed, err := s.repo.UpdateOrderStatus(ctx, t)
	if err != nil || !changed {
		return err
	}
	s.flushStockCaches(ctx)
	if s.onStatusChanged != nil {
		s.onStatusChanged(ctx, t.Code, t.Actor)
	}
	if t.Status == "DA_HUY" && s.onOrderCancelled != nil {
		s.onOrderCancelled(ctx, orderID)
	}
	if t.Status == "HOAN_THANH" && s.onOrderCompleted != nil {
		s.onOrderCompleted(ctx, orderID)
	}
	return nil
}

// ReportTransfer marks the buyer's own bank order as paid-pending-confirmation.
func (s *Service) ReportTransfer(ctx context.Context, code string, userID uuid.UUID) error {
	first, err := s.repo.ReportTransfer(ctx, code, userID)
	if err != nil || !first {
		return err
	}
	s.flushStockCaches(ctx)
	if s.onTransfer != nil {
		s.onTransfer(ctx, code)
	}
	return nil
}

func (s *Service) flushStockCaches(ctx context.Context) {
	if s.cache == nil {
		return
	}
	_ = s.cache.FlushPattern(ctx, "admin:metrics:overview:*")
	_ = s.cache.FlushPattern(ctx, "catalog:product:*")
	_ = s.cache.Del(ctx, "catalog:home:overview")
	_ = s.cache.FlushPattern(ctx, "etag:*")
}

// UpdateOrderDetails validates and persists editable customer info on an order.
func (s *Service) UpdateOrderDetails(ctx context.Context, code string, in UpdateOrderInput) (*Order, error) {
	in.CustomerName = strings.TrimSpace(in.CustomerName)
	in.Phone = strings.TrimSpace(in.Phone)
	in.Address = strings.TrimSpace(in.Address)
	in.VINNote = strings.TrimSpace(in.VINNote)
	if in.CustomerName == "" || in.Phone == "" || in.Address == "" {
		return nil, ErrEmptyCustomerInfo
	}
	if err := s.repo.UpdateOrderDetails(ctx, code, in); err != nil {
		return nil, err
	}
	if s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "admin:metrics:overview:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return s.GetOrderByCode(ctx, code)
}

// DeleteCancelledOrder deletes an order only if it is already cancelled (DA_HUY).
func (s *Service) DeleteCancelledOrder(ctx context.Context, code string) error {
	if err := s.repo.DeleteCancelledOrder(ctx, code); err != nil {
		return err
	}
	if s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "admin:metrics:overview:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return nil
}

// GetAdminOverview aggregates operational dashboard counts with flexible days cache.
func (s *Service) GetAdminOverview(ctx context.Context, days int) (*AdminOverview, error) {
	if days <= 0 || days > 365 {
		days = 7
	}
	cacheKey := fmt.Sprintf("admin:metrics:overview:days:%d", days)
	if s.cache != nil {
		var overview AdminOverview
		if ok, _ := s.cache.GetJSON(ctx, cacheKey, &overview); ok {
			return &overview, nil
		}
	}
	res, err := s.repo.GetAdminMetrics(ctx, days)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, cacheKey, res, 60*time.Second)
	}
	return res, err
}

// ValidateCoupon checks coupon eligibility for a checkout subtotal.
func (s *Service) ValidateCoupon(ctx context.Context, in ValidateCouponInput) (*ValidateCouponResult, error) {
	return s.repo.ValidateCoupon(ctx, in.Code, in.Subtotal, in.Items)
}

// ListCoupons lists coupons; activeOnly filters to currently usable vouchers.
func (s *Service) ListCoupons(ctx context.Context, activeOnly bool) ([]Coupon, error) {
	return s.repo.ListCoupons(ctx, activeOnly)
}

// CreateCoupon adds a new coupon code.
func (s *Service) CreateCoupon(ctx context.Context, in UpsertCouponInput) (*Coupon, error) {
	if err := normalizeCouponInput(&in); err != nil {
		return nil, err
	}
	c, err := s.repo.CreateCoupon(ctx, in)
	return c, mapCouponDBError(err)
}

// UpdateCoupon modifies an existing coupon code.
func (s *Service) UpdateCoupon(ctx context.Context, id uuid.UUID, in UpsertCouponInput) (*Coupon, error) {
	if err := normalizeCouponInput(&in); err != nil {
		return nil, err
	}
	c, err := s.repo.UpdateCoupon(ctx, id, in)
	return c, mapCouponDBError(err)
}

// DeleteCoupon deletes a coupon code.
func (s *Service) DeleteCoupon(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteCoupon(ctx, id)
}

// StartExpirySweeper periodically cancels unpaid bank orders past their reservation window.
func (s *Service) StartExpirySweeper(ctx context.Context) {
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				codes, err := s.repo.ExpiredOrderCodes(ctx)
				if err != nil {
					slog.Error("list expired orders", "error", err)
					continue
				}
				for _, code := range codes {
					t := Transition{Code: code, Status: "DA_HUY", Actor: "SYSTEM", Note: "PAYMENT_EXPIRED", Expired: true}
					if err := s.Transition(ctx, t); err != nil {
						slog.Error("expire order", "code", code, "error", err)
					}
				}
			}
		}
	}()
}

func isOrderCodeClash(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "orders_order_code_key"
}

// No 0/O/1/I so a customer can retype the code into a bank transfer note.
const codeAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

// generateOrderCode returns KV-<YEAR>-<8 random characters>.
func (s *Service) generateOrderCode() (string, error) {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	for i := range b {
		b[i] = codeAlphabet[int(b[i])%len(codeAlphabet)]
	}
	return fmt.Sprintf("KV-%d-%s", time.Now().Year(), b), nil
}
