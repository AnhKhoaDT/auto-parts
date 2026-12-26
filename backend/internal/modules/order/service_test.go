package order

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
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
	if !strings.HasPrefix(code, "KV-") || len(code) != 16 {
		t.Fatalf("unexpected order code format: %q", code)
	}
}

func TestCheckTransition(t *testing.T) {
	buyer := uuid.New()
	cancel := Transition{Status: "DA_HUY", Actor: "USER", BuyerID: &buyer}
	expire := Transition{Status: "DA_HUY", Actor: "SYSTEM", Expired: true}
	cases := []struct {
		name              string
		t                 Transition
		prev              string
		reported, expired bool
		changed, ok       bool
	}{
		{"shop cancels", Transition{Status: "DA_HUY", Actor: "SELLER"}, "DANG_XU_LY", false, false, true, true},
		{"shop repeats cancel", Transition{Status: "DA_HUY", Actor: "SELLER"}, "DA_HUY", false, false, false, false},
		{"admin repeat is a no-op", Transition{Status: "DA_HUY", Actor: "ADMIN"}, "DA_HUY", false, false, false, true},
		{"completed is final", Transition{Status: "DA_HUY", Actor: "ADMIN"}, "HOAN_THANH", false, false, false, false},
		{"buyer cancels unpaid", cancel, "CHO_THANH_TOAN", false, false, true, true},
		{"buyer cannot cancel after paying", cancel, "CHO_THANH_TOAN", true, false, false, false},
		{"buyer cancels unshipped COD", cancel, "DANG_XU_LY", false, false, true, true},
		{"buyer cannot cancel shipping", cancel, "DANG_GIAO_2H", false, false, false, false},
		{"sweeper cancels expired", expire, "CHO_THANH_TOAN", false, true, true, true},
		{"sweeper spares reported", expire, "CHO_THANH_TOAN", true, false, false, true},
	}
	for _, c := range cases {
		changed, err := checkTransition(c.t, c.prev, "COD", c.reported, c.expired)
		if changed != c.changed || (err == nil) != c.ok {
			t.Errorf("%s: changed=%v err=%v", c.name, changed, err)
		}
	}
}

func TestBuyerCannotCancelPaidTransfer(t *testing.T) {
	if buyerMayCancel("DANG_XU_LY", "VIETQR", false) {
		t.Fatal("a confirmed transfer needs a refund, not a self-cancel")
	}
}

func TestSplitFunding(t *testing.T) {
	if subsidy, base := splitFunding(500000, 50000, true); subsidy != 50000 || base != 500000 {
		t.Fatalf("platform voucher: %d %d", subsidy, base)
	}
	if subsidy, base := splitFunding(500000, 50000, false); subsidy != 0 || base != 450000 {
		t.Fatalf("shop voucher: %d %d", subsidy, base)
	}
}
