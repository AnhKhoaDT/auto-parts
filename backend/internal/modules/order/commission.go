package order

import "time"

// feePolicy is a shop's fee override together with the platform defaults.
type feePolicy struct {
	platformOwned   bool
	sellerMode      string
	sellerRate      float64
	sellerFreeUntil *time.Time
	defaultMode     string
	defaultRate     float64
	freeFrom        *time.Time
	freeUntil       *time.Time
}

// effectiveCommissionRate returns the percentage charged on an order placed at now.
func effectiveCommissionRate(now time.Time, p feePolicy) float64 {
	if p.platformOwned || (p.sellerFreeUntil != nil && now.Before(*p.sellerFreeUntil)) {
		return 0
	}
	switch p.sellerMode {
	case "PERCENT":
		return p.sellerRate
	case "DEFAULT":
	default:
		return 0
	}
	switch p.defaultMode {
	case "PERCENT":
		return p.defaultRate
	case "FREE":
		started := p.freeFrom == nil || !now.Before(*p.freeFrom)
		if started && (p.freeUntil == nil || now.Before(*p.freeUntil)) {
			return 0
		}
		return p.defaultRate
	}
	// shortcut: monthly fees are not invoiced yet, add billing when the platform starts charging them.
	return 0
}
