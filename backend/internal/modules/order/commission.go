package order

import "time"

// FeePolicy is a shop's fee override together with the platform defaults.
type FeePolicy struct {
	PlatformOwned   bool
	SellerMode      string
	SellerRate      float64
	SellerFreeUntil *time.Time
	DefaultMode     string
	DefaultRate     float64
	FreeFrom        *time.Time
	FreeUntil       *time.Time
}

// EffectiveRate returns the percentage charged on an order placed at now.
func EffectiveRate(now time.Time, p FeePolicy) float64 {
	if p.PlatformOwned || (p.SellerFreeUntil != nil && now.Before(*p.SellerFreeUntil)) {
		return 0
	}
	switch p.SellerMode {
	case "PERCENT":
		return p.SellerRate
	case "DEFAULT":
	default:
		return 0
	}
	switch p.DefaultMode {
	case "PERCENT":
		return p.DefaultRate
	case "FREE":
		started := p.FreeFrom == nil || !now.Before(*p.FreeFrom)
		if started && (p.FreeUntil == nil || now.Before(*p.FreeUntil)) {
			return 0
		}
		return p.DefaultRate
	}
	// shortcut: monthly fees are not invoiced yet, add billing when the platform starts charging them.
	return 0
}

// ChargedRate keeps the old rate while an announced increase is still inside its notice period.
func ChargedRate(now time.Time, p FeePolicy, holdRate *float64, holdUntil *time.Time) float64 {
	rate := EffectiveRate(now, p)
	if holdRate != nil && holdUntil != nil && now.Before(*holdUntil) {
		return min(rate, *holdRate)
	}
	return rate
}
