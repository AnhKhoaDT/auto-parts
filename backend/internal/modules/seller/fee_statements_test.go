package seller

import (
	"testing"
	"time"
)

func TestMonthlyFeeDue(t *testing.T) {
	start := time.Date(2027, 2, 1, 0, 0, 0, 0, billingZone)
	later, earlier := start.AddDate(0, 0, 10), start.AddDate(0, 0, -10)
	for name, tc := range map[string]struct {
		p    monthlyPolicy
		want int64
	}{
		"own monthly":        {monthlyPolicy{mode: "MONTHLY_FIXED", fee: 50000}, 50000},
		"default monthly":    {monthlyPolicy{mode: "DEFAULT", defaultMode: "MONTHLY_FIXED", defaultFee: 50000}, 50000},
		"default percent":    {monthlyPolicy{mode: "DEFAULT", defaultMode: "PERCENT", defaultFee: 50000}, 0},
		"own percent":        {monthlyPolicy{mode: "PERCENT", defaultMode: "MONTHLY_FIXED", defaultFee: 50000}, 0},
		"still free":         {monthlyPolicy{mode: "MONTHLY_FIXED", fee: 50000, freeUntil: &later}, 0},
		"free period passed": {monthlyPolicy{mode: "MONTHLY_FIXED", fee: 50000, freeUntil: &earlier}, 50000},
	} {
		if got := monthlyFeeDue(start, tc.p); got != tc.want {
			t.Errorf("%s: got %d, want %d", name, got, tc.want)
		}
	}
	if _, err := parseMonth("2027-13"); err == nil {
		t.Error("month 13 must be rejected")
	}
}
