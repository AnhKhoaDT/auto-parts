package catalog

import (
	"fmt"
	"unicode/utf8"
)

// validateSiteSettings rejects values that exceed column limits or are out of range.
func validateSiteSettings(in UpdateSiteSettingsInput) error {
	limits := []struct {
		name string
		val  *string
		max  int
	}{
		{"hotline", in.Hotline, 50}, {"zalo", in.Zalo, 50}, {"working_hours", in.WorkingHours, 100},
		{"announcement", in.Announcement, 255}, {"company_name", in.CompanyName, 255},
		{"support_email", in.SupportEmail, 100}, {"bank_code", in.BankCode, 32},
		{"bank_name", in.BankName, 150}, {"bank_account_number", in.BankAccountNumber, 64},
		{"bank_account_name", in.BankAccountName, 150},
	}
	for _, l := range limits {
		if l.val != nil && utf8.RuneCountInString(*l.val) > l.max {
			return fmt.Errorf("%s must be at most %d characters", l.name, l.max)
		}
	}
	for name, fee := range map[string]*int64{
		"express_shipping_fee": in.ExpressShippingFee, "standard_shipping_fee": in.StandardShippingFee,
		"free_ship_threshold": in.FreeShipThreshold,
	} {
		if fee != nil && (*fee < 0 || *fee > 1_000_000_000) {
			return fmt.Errorf("%s is out of range", name)
		}
	}
	return nil
}
