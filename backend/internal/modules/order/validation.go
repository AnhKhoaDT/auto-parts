package order

import (
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

var vnPhonePattern = regexp.MustCompile(`^(0|\+84)[0-9]{9,10}$`)

const (
	maxOrderItems   = 50
	maxItemQuantity = 999
)

// normalizeOrderInput trims text fields and rejects values that cannot be a real checkout.
func normalizeOrderInput(in *CreateOrderInput) error {
	in.CustomerName = strings.TrimSpace(in.CustomerName)
	in.Phone = strings.ReplaceAll(strings.TrimSpace(in.Phone), " ", "")
	in.Address = strings.TrimSpace(in.Address)
	in.VINNote = strings.TrimSpace(in.VINNote)
	in.PaymentMethod = strings.ToUpper(strings.TrimSpace(in.PaymentMethod))
	if in.CustomerName == "" || in.Phone == "" || in.Address == "" {
		return ErrEmptyCustomerInfo
	}
	if len(in.Items) == 0 {
		return ErrEmptyItems
	}
	if n := utf8.RuneCountInString(in.CustomerName); n < 2 || n > 100 {
		return fmt.Errorf("%w: customer name must be 2-100 characters", ErrInvalidOrder)
	}
	if !vnPhonePattern.MatchString(in.Phone) {
		return fmt.Errorf("%w: phone must be a Vietnamese number such as 0901234567", ErrInvalidOrder)
	}
	if n := utf8.RuneCountInString(in.Address); n < 5 || n > 300 {
		return fmt.Errorf("%w: address must be 5-300 characters", ErrInvalidOrder)
	}
	if utf8.RuneCountInString(in.VINNote) > 200 {
		return fmt.Errorf("%w: vehicle note must be at most 200 characters", ErrInvalidOrder)
	}
	switch in.PaymentMethod {
	case "VIETQR", "COD", "DEBT":
	default:
		return fmt.Errorf("%w: unsupported payment method", ErrInvalidOrder)
	}
	if len(in.Items) > maxOrderItems {
		return fmt.Errorf("%w: too many items", ErrInvalidOrder)
	}
	for _, it := range in.Items {
		if it.Quantity < 1 || it.Quantity > maxItemQuantity {
			return fmt.Errorf("%w: item quantity must be 1-%d", ErrInvalidOrder, maxItemQuantity)
		}
	}
	return nil
}
