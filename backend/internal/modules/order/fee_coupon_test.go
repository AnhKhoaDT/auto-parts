package order

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestEffectiveCommissionRate(t *testing.T) {
	now := time.Now()
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	base := feePolicy{sellerMode: "DEFAULT", sellerRate: 7, defaultMode: "PERCENT", defaultRate: 5}
	cases := map[string]struct {
		edit func(*feePolicy)
		want float64
	}{
		"default percent":    {func(*feePolicy) {}, 5},
		"own percent":        {func(p *feePolicy) { p.sellerMode = "PERCENT" }, 7},
		"own free":           {func(p *feePolicy) { p.sellerMode = "FREE" }, 0},
		"own monthly":        {func(p *feePolicy) { p.sellerMode = "MONTHLY_FIXED" }, 0},
		"seller free period": {func(p *feePolicy) { p.sellerFreeUntil = &future }, 0},
		"expired free":       {func(p *feePolicy) { p.sellerFreeUntil = &past }, 5},
		"platform free now":  {func(p *feePolicy) { p.defaultMode, p.freeFrom, p.freeUntil = "FREE", &past, &future }, 0},
		"platform free over": {func(p *feePolicy) { p.defaultMode, p.freeUntil = "FREE", &past }, 5},
		"platform shop":      {func(p *feePolicy) { p.platformOwned = true }, 0},
	}
	for name, c := range cases {
		p := base
		c.edit(&p)
		if got := effectiveCommissionRate(now, p); got != c.want {
			t.Errorf("%s: got %v want %v", name, got, c.want)
		}
	}
}

func TestShopVoucherOnlyDiscountsItsShop(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	voucher := Coupon{IsActive: true, DiscountType: "PERCENT", DiscountValue: 10}
	cand := []couponCandidate{{coupon: voucher, sellerID: &b}}
	picked, discount, err := pickCoupon(cand, 300000, map[uuid.UUID]int64{a: 100000, b: 200000})
	if err != nil || discount != 20000 {
		t.Fatalf("got %d, %v", discount, err)
	}
	got := splitDiscount([]SellerGroup{{SellerID: a, Subtotal: 100000}, {SellerID: b, Subtotal: 200000}}, discount, picked.sellerID)
	if got[0] != 0 || got[1] != 20000 {
		t.Fatalf("split %v", got)
	}
	if _, _, err := pickCoupon(nil, 300000, nil); err == nil {
		t.Fatal("unknown code must fail")
	}
}
