package seller

import (
	"errors"
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"
)

var (
	ErrInvalidInput   = errors.New("invalid input")
	ErrAlreadyApplied = errors.New("user already has a seller application")
	ErrNotFound       = errors.New("seller resource not found")
	ErrForbidden      = errors.New("seller access forbidden")
	ErrInvalidStatus  = errors.New("invalid status transition")
)

func isSafeHTTPURL(raw string) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return true
	}
	u, err := url.Parse(trimmed)
	if err != nil {
		return false
	}
	return (u.Scheme == "https" || u.Scheme == "http") && u.Host != ""
}

func validateApplyInput(in *ApplySellerInput) error {
	in.ShopName = strings.TrimSpace(in.ShopName)
	in.Phone = strings.TrimSpace(in.Phone)
	in.Address = strings.TrimSpace(in.Address)
	in.Province = strings.TrimSpace(in.Province)
	in.Description = strings.TrimSpace(in.Description)
	in.BankCode = strings.ToUpper(strings.TrimSpace(in.BankCode))
	in.BankName = strings.TrimSpace(in.BankName)
	in.BankAccountNumber = strings.TrimSpace(in.BankAccountNumber)
	in.BankAccountName = strings.TrimSpace(in.BankAccountName)

	if n := utf8.RuneCountInString(in.ShopName); n < 2 || n > 120 {
		return fmt.Errorf("%w: shop_name must be 2-120 characters", ErrInvalidInput)
	}
	if len(in.Phone) < 8 || len(in.Phone) > 20 {
		return fmt.Errorf("%w: phone is invalid", ErrInvalidInput)
	}
	if in.Address == "" {
		return fmt.Errorf("%w: address is required", ErrInvalidInput)
	}
	if !isSafeHTTPURL(in.LogoURL) {
		return fmt.Errorf("%w: logo_url must be http or https", ErrInvalidInput)
	}
	return nil
}

func validateProductInput(in *UpsertSellerProductInput) error {
	in.Name = strings.TrimSpace(in.Name)
	in.OEMNumber = strings.TrimSpace(in.OEMNumber)
	in.SKU = strings.TrimSpace(in.SKU)
	in.Grade = strings.ToUpper(strings.TrimSpace(in.Grade))
	if in.Grade == "" {
		in.Grade = "OEM"
	}
	if in.Grade != "GENUINE" && in.Grade != "OEM" && in.Grade != "AFTERMARKET_PREMIUM" {
		return fmt.Errorf("%w: invalid grade", ErrInvalidInput)
	}
	if utf8.RuneCountInString(in.Name) < 2 {
		return fmt.Errorf("%w: product name is required", ErrInvalidInput)
	}
	if in.OEMNumber == "" || in.SKU == "" {
		return fmt.Errorf("%w: oem_number and sku are required", ErrInvalidInput)
	}
	if in.RetailPrice <= 0 {
		return fmt.Errorf("%w: retail_price must be greater than zero", ErrInvalidInput)
	}
	if in.StockQuantity < 0 {
		return fmt.Errorf("%w: stock_quantity cannot be negative", ErrInvalidInput)
	}
	if in.WarrantyMonths < 0 {
		in.WarrantyMonths = 0
	}
	if !isSafeHTTPURL(in.ImageURL) {
		return fmt.Errorf("%w: image_url must be http or https", ErrInvalidInput)
	}
	return nil
}

func isValidApprovalStatus(status string) bool {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case StatusPending, StatusApproved, StatusRejected, StatusSuspended:
		return true
	default:
		return false
	}
}

func isValidOrderStatusTransition(from, to string) bool {
	allowed := map[string]map[string]bool{
		"CHO_THANH_TOAN": {"DANG_XU_LY": true, "DA_HUY": true},
		"DANG_XU_LY":     {"DANG_GIAO_2H": true, "DA_HUY": true},
		"DANG_GIAO_2H":   {"HOAN_THANH": true, "DA_HUY": true},
	}
	return allowed[strings.ToUpper(from)][strings.ToUpper(to)]
}
