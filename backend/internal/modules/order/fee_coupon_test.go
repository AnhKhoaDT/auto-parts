package order

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestEffectiveCommissionRate(t *testing.T) {
	now := time.Now()
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	base := FeePolicy{SellerMode: "DEFAULT", SellerRate: 7, DefaultMode: "PERCENT", DefaultRate: 5}
	cases := map[string]struct {
		edit func(*FeePolicy)
		want float64
	}{
		"default percent":    {func(*FeePolicy) {}, 5},
		"own percent":        {func(p *FeePolicy) { p.SellerMode = "PERCENT" }, 7},
		"own free":           {func(p *FeePolicy) { p.SellerMode = "FREE" }, 0},
		"own monthly":        {func(p *FeePolicy) { p.SellerMode = "MONTHLY_FIXED" }, 0},
		"seller free period": {func(p *FeePolicy) { p.SellerFreeUntil = &future }, 0},
		"expired free":       {func(p *FeePolicy) { p.SellerFreeUntil = &past }, 5},
		"platform free now":  {func(p *FeePolicy) { p.DefaultMode, p.FreeFrom, p.FreeUntil = "FREE", &past, &future }, 0},
		"platform free over": {func(p *FeePolicy) { p.DefaultMode, p.FreeUntil = "FREE", &past }, 5},
		"platform shop":      {func(p *FeePolicy) { p.PlatformOwned = true }, 0},
	}
	for name, c := range cases {
		p := base
		c.edit(&p)
		if got := EffectiveRate(now, p); got != c.want {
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

func TestChargedRateWaitsForNotice(t *testing.T) {
	now := time.Now()
	p := FeePolicy{SellerMode: "PERCENT", SellerRate: 8}
	old, later, earlier := 5.0, now.Add(time.Hour), now.Add(-time.Hour)
	if got := ChargedRate(now, p, &old, &later); got != 5 {
		t.Errorf("during notice: %v", got)
	}
	if got := ChargedRate(now, p, &old, &earlier); got != 8 {
		t.Errorf("after notice: %v", got)
	}
}
