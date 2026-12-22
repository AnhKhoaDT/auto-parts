package order

import (
	"testing"

	"github.com/google/uuid"
)

func TestAllocateDiscountRemainderOnLastGroup(t *testing.T) {
	subtotals := []int64{100000, 100000, 100000}
	got := AllocateDiscount(subtotals, 10000)
	if got[0] != 3333 || got[1] != 3333 || got[2] != 3334 {
		t.Fatalf("unexpected allocation: %v", got)
	}
	var total int64
	for _, v := range got {
		total += v
	}
	if total != 10000 {
		t.Fatalf("sum=%d, want 10000", total)
	}
}

func TestAllocateDiscountCapsAtSubtotal(t *testing.T) {
	subtotals := []int64{50000, 150000}
	got := AllocateDiscount(subtotals, 999999)
	if got[0] != 50000 || got[1] != 150000 {
		t.Fatalf("expected capped allocation [50000 150000], got %v", got)
	}
}

func TestGroupItemsBySellerDeterministic(t *testing.T) {
	s1 := uuid.MustParse("00000000-0000-0000-0000-000000000001")
	s2 := uuid.MustParse("00000000-0000-0000-0000-000000000002")
	items := []OrderItem{
		{SellerID: s2, UnitPrice: 200000, Quantity: 2},
		{SellerID: s1, UnitPrice: 100000, Quantity: 1},
		{SellerID: s2, UnitPrice: 50000, Quantity: 1},
	}
	groups := GroupItemsBySeller(items)
	if len(groups) != 2 {
		t.Fatalf("expected 2 groups, got %d", len(groups))
	}
	if groups[0].SellerID != s1 || groups[0].Subtotal != 100000 {
		t.Fatalf("unexpected first group: %+v", groups[0])
	}
	if groups[1].SellerID != s2 || groups[1].Subtotal != 450000 {
		t.Fatalf("unexpected second group: %+v", groups[1])
	}
}

func TestComputeCommission(t *testing.T) {
	if got := ComputeCommission(1000000, 5.0); got != 50000 {
		t.Fatalf("got %d, want 50000", got)
	}
	if got := ComputeCommission(1000000, 0); got != 0 {
		t.Fatalf("got %d, want 0", got)
	}
}
