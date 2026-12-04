package order

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func TestCreateOrderValidation(t *testing.T) {
	ctx := context.Background()
	svc := NewService(nil, nil)

	_, err := svc.CreateOrder(ctx, CreateOrderInput{}, nil)
	if !errors.Is(err, ErrEmptyCustomerInfo) {
		t.Fatalf("expected ErrEmptyCustomerInfo, got %v", err)
	}

	_, err = svc.CreateOrder(ctx, CreateOrderInput{
		CustomerName: "Tran Van B",
		Phone:        "0909123456",
		Address:      "123 Le Loi, Q1",
	}, nil)
	if !errors.Is(err, ErrEmptyItems) {
		t.Fatalf("expected ErrEmptyItems, got %v", err)
	}
}

func TestUpdateOrderStatusValidation(t *testing.T) {
	ctx := context.Background()
	svc := NewService(nil, nil)

	err := svc.UpdateOrderStatus(ctx, "KV-2026-1001", "INVALID_STATE")
	if !errors.Is(err, ErrInvalidStatus) {
		t.Fatalf("expected ErrInvalidStatus, got %v", err)
	}
}

func TestGenerateOrderCodeFormat(t *testing.T) {
	svc := NewService(nil, nil)
	code, err := svc.generateOrderCode()
	if err != nil {
		t.Fatalf("generateOrderCode failed: %v", err)
	}
	if !strings.HasPrefix(code, "KV-") || len(code) != 12 {
		t.Fatalf("unexpected order code format: %q", code)
	}
}
