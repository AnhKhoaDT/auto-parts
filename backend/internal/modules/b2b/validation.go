package b2b

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	// ErrInvalidGarage marks garage input that failed validation.
	ErrInvalidGarage = errors.New("invalid garage")
	// ErrDuplicateGarage marks a garage code that already exists.
	ErrDuplicateGarage = errors.New("garage code already exists")
	// ErrGarageNotFound marks a garage id that does not exist.
	ErrGarageNotFound = errors.New("garage not found")
)

var (
	vnPhonePattern = regexp.MustCompile(`^(0|\+84)[0-9]{9,10}$`)
	validTiers     = map[string]bool{"SILVER": true, "GOLD": true, "VIP": true}
	validStatuses  = map[string]bool{"ACTIVE": true, "SUSPENDED": true, "PENDING": true}
)

const maxCreditLimit = 10_000_000_000

func invalidGarage(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidGarage, fmt.Sprintf(format, args...))
}

func checkGarageText(field, v string, min, max int) error {
	if n := utf8.RuneCountInString(v); n < min || n > max {
		return invalidGarage("%s must be %d-%d characters", field, min, max)
	}
	return nil
}

func checkGaragePhone(phone string) error {
	if !vnPhonePattern.MatchString(strings.ReplaceAll(phone, " ", "")) {
		return invalidGarage("phone must be a Vietnamese number such as 0901234567")
	}
	return nil
}

func checkTerms(tier string, discount int, limit int64) error {
	switch {
	case !validTiers[tier]:
		return invalidGarage("tier must be SILVER, GOLD or VIP")
	case discount < 0 || discount > 50:
		return invalidGarage("discount_percent must be between 0 and 50")
	case limit < 0 || limit > maxCreditLimit:
		return invalidGarage("credit_limit must be between 0 and %d", int64(maxCreditLimit))
	}
	return nil
}

func normalizeCreateGarage(in *CreateGarageInput) error {
	in.Name, in.ManagerName = strings.TrimSpace(in.Name), strings.TrimSpace(in.ManagerName)
	in.Phone, in.Address = strings.TrimSpace(in.Phone), strings.TrimSpace(in.Address)
	in.Province, in.Tier = strings.TrimSpace(in.Province), strings.ToUpper(strings.TrimSpace(in.Tier))
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	if in.Tier == "" {
		in.Tier = "GOLD"
	}
	if in.DiscountPercent == 0 {
		in.DiscountPercent = 15
	}
	if in.CreditLimit == 0 {
		in.CreditLimit = 50_000_000
	}
	for _, err := range []error{
		checkGarageText("name", in.Name, 2, 120), checkGarageText("manager_name", in.ManagerName, 0, 100),
		checkGarageText("address", in.Address, 0, 300), checkGarageText("province", in.Province, 0, 80),
		checkGarageText("code", in.Code, 0, 32), checkGaragePhone(in.Phone), checkTerms(in.Tier, in.DiscountPercent, in.CreditLimit),
	} {
		if err != nil {
			return err
		}
	}
	if in.CurrentDebt < 0 || in.CurrentDebt > in.CreditLimit {
		return invalidGarage("current_debt must be between 0 and credit_limit")
	}
	return nil
}

func normalizeUpdateGarage(in *UpdateGarageInput) error {
	for field, v := range map[string]*string{"name": in.Name, "manager_name": in.ManagerName, "address": in.Address, "province": in.Province} {
		if v == nil {
			continue
		}
		*v = strings.TrimSpace(*v)
		min := 0
		if field == "name" {
			min = 2
		}
		if err := checkGarageText(field, *v, min, 300); err != nil {
			return err
		}
	}
	if in.Phone != nil {
		if err := checkGaragePhone(strings.TrimSpace(*in.Phone)); err != nil {
			return err
		}
	}
	if in.Tier != nil {
		t := strings.ToUpper(strings.TrimSpace(*in.Tier))
		in.Tier = &t
		if !validTiers[t] {
			return invalidGarage("tier must be SILVER, GOLD or VIP")
		}
	}
	if in.Status != nil {
		st := strings.ToUpper(strings.TrimSpace(*in.Status))
		in.Status = &st
		if !validStatuses[st] {
			return invalidGarage("status must be ACTIVE, SUSPENDED or PENDING")
		}
	}
	if in.DiscountPercent != nil && (*in.DiscountPercent < 0 || *in.DiscountPercent > 50) {
		return invalidGarage("discount_percent must be between 0 and 50")
	}
	for field, v := range map[string]*int64{"credit_limit": in.CreditLimit, "current_debt": in.CurrentDebt} {
		if v != nil && (*v < 0 || *v > maxCreditLimit) {
			return invalidGarage("%s must be between 0 and %d", field, int64(maxCreditLimit))
		}
	}
	return nil
}

func mapGarageDBError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return ErrDuplicateGarage
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrGarageNotFound
	}
	return err
}
