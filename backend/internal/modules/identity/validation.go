package identity

import (
	"errors"
	"fmt"
	"net/mail"
	"regexp"
	"strings"
	"unicode/utf8"
)

// ErrInvalidInput marks a request field that failed validation.
var ErrInvalidInput = errors.New("invalid input")

var vnPhonePattern = regexp.MustCompile(`^(0|\+84)[0-9]{9,10}$`)

func validateEmail(email string) error {
	if len(email) > 254 {
		return fmt.Errorf("%w: email is too long", ErrInvalidInput)
	}
	if addr, err := mail.ParseAddress(email); err != nil || addr.Address != email || !strings.Contains(email[strings.LastIndex(email, "@"):], ".") {
		return fmt.Errorf("%w: email format is invalid", ErrInvalidInput)
	}
	return nil
}

func validateFullName(name string) error {
	if n := utf8.RuneCountInString(name); n < 2 || n > 100 {
		return fmt.Errorf("%w: full_name must be 2-100 characters", ErrInvalidInput)
	}
	return nil
}

func validatePhone(phone *string) error {
	if phone == nil || strings.TrimSpace(*phone) == "" {
		return nil
	}
	if !vnPhonePattern.MatchString(strings.ReplaceAll(strings.TrimSpace(*phone), " ", "")) {
		return fmt.Errorf("%w: phone must be a Vietnamese number such as 0901234567", ErrInvalidInput)
	}
	return nil
}

func validatePasswordLength(password string) error {
	if len(password) > 72 {
		return fmt.Errorf("%w: password must be at most 72 bytes", ErrInvalidInput)
	}
	return nil
}
