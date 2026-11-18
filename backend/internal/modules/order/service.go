package order

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/google/uuid"
)

var (
	ErrEmptyCustomerInfo = errors.New("customer name, phone and address are required")
	ErrEmptyItems        = errors.New("order must contain at least one item")
	ErrInvalidStatus     = errors.New("invalid order fulfillment status")
	ErrOrderNotFound     = errors.New("order not found")
)

var validStatuses = map[string]bool{
	"CHO_THANH_TOAN": true,
	"DANG_XU_LY":     true,
	"DANG_GIAO_2H":   true,
	"HOAN_THANH":     true,
	"DA_HUY":         true,
}

// Service coordinates business logic for checkout, status transitions, and garage orders.
type Service struct {
	repo *Repository
}

// NewService instantiates order domain service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// CreateOrder validates line items and assigns unique human-readable code.
func (s *Service) CreateOrder(ctx context.Context, input CreateOrderInput, userID *uuid.UUID) (*Order, error) {
	if input.CustomerName == "" || input.Phone == "" || input.Address == "" {
		return nil, ErrEmptyCustomerInfo
	}
	if len(input.Items) == 0 {
		return nil, ErrEmptyItems
	}

	orderCode, err := s.generateOrderCode()
	if err != nil {
		return nil, fmt.Errorf("generate code: %w", err)
	}

	return s.repo.CreateOrder(ctx, input, userID, orderCode)
}

// ListAdminOrders returns order list for operations with search and filter.
func (s *Service) ListAdminOrders(ctx context.Context, status, search string) ([]Order, error) {
	return s.repo.ListOrders(ctx, status, search)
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

// UpdateOrderStatus transitions order lifecycle after verifying state validity.
func (s *Service) UpdateOrderStatus(ctx context.Context, code, newStatus string) error {
	if !validStatuses[newStatus] {
		return ErrInvalidStatus
	}
	return s.repo.UpdateOrderStatus(ctx, code, newStatus)
}

// GetAdminOverview aggregates operational dashboard counts and recent orders.
func (s *Service) GetAdminOverview(ctx context.Context) (*AdminOverview, error) {
	return s.repo.GetAdminMetrics(ctx)
}

// generateOrderCode generates standard enterprise code: KV-<YEAR>-<RAND4>.
func (s *Service) generateOrderCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(9000))
	if err != nil {
		return "", err
	}
	codeNum := n.Int64() + 1000
	year := time.Now().Year()
	return fmt.Sprintf("KV-%d-%d", year, codeNum), nil
}
