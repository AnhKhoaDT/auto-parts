package catalog

import (
	"fmt"
	"strings"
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
	for _, links := range []*[]FooterLinkItem{in.CustomerSupportLinks, in.AboutLinks, in.LegalLinks} {
		if links == nil {
			continue
		}
		for _, l := range *links {
			if !safeLinkURL(l.URL) {
				return fmt.Errorf("link URL must start with /, http:// or https://")
			}
		}
	}
	if in.LegalInfo != nil {
		for key, val := range *in.LegalInfo {
			if !legalInfoKeys[key] {
				return fmt.Errorf("unknown legal_info key %q", key)
			}
			if utf8.RuneCountInString(val) > 500 {
				return fmt.Errorf("%s must be at most 500 characters", key)
			}
		}
	}
	return nil
}

var legalInfoKeys = map[string]bool{
	"legal_representative": true, "business_reg_number": true, "business_reg_date": true, "business_reg_place": true,
	"tax_code": true, "moit_registration": true, "data_protection_contact": true, "data_retention": true,
	"complaint_response_time": true, "complaint_resolve_time": true, "return_window": true, "refund_time": true,
	"delivery_estimate": true, "recruitment_info": true,
}

// safeLinkURL blocks javascript: and protocol-relative targets in footer links.
func safeLinkURL(u string) bool {
	if u == "" || u == "#" {
		return true
	}
	if strings.HasPrefix(u, "/") {
		return !strings.HasPrefix(u, "//") && !strings.HasPrefix(u, "/\\")
	}
	return strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "http://")
}
