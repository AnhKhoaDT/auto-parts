package quote

import (
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

var vnPhonePattern = regexp.MustCompile(`^(0|\+84)[0-9]{9,10}$`)

// validateQuoteInput trims fields and enforces length and phone format limits.
func validateQuoteInput(in *CreateQuoteInput) error {
	in.GarageName = strings.TrimSpace(in.GarageName)
	in.Phone = strings.ReplaceAll(strings.TrimSpace(in.Phone), " ", "")
	in.VehicleInfo = strings.TrimSpace(in.VehicleInfo)
	in.PartList = strings.TrimSpace(in.PartList)
	if in.GarageName == "" || in.Phone == "" || in.PartList == "" {
		return ErrEmptyQuoteFields
	}
	switch {
	case utf8.RuneCountInString(in.GarageName) < 2 || utf8.RuneCountInString(in.GarageName) > 120:
		return fmt.Errorf("%w: garage_name must be 2-120 characters", ErrEmptyQuoteFields)
	case !vnPhonePattern.MatchString(in.Phone):
		return fmt.Errorf("%w: phone must be a Vietnamese number such as 0901234567", ErrEmptyQuoteFields)
	case utf8.RuneCountInString(in.VehicleInfo) > 200:
		return fmt.Errorf("%w: vehicle_info must be at most 200 characters", ErrEmptyQuoteFields)
	case utf8.RuneCountInString(in.PartList) < 3 || utf8.RuneCountInString(in.PartList) > 4000:
		return fmt.Errorf("%w: part_list must be 3-4000 characters", ErrEmptyQuoteFields)
	}
	return nil
}
