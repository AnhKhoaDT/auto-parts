package identity

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	phoneCodeTTL      = 5 * time.Minute
	phoneCodeCooldown = 60 * time.Second
	phoneCodeAttempts = 5
	phoneCodeDailyCap = 5
)

var (
	ErrInvalidPhone   = errors.New("a Vietnamese mobile number is required")
	ErrCodeCooldown   = errors.New("please wait before asking for another code")
	ErrCodeDailyLimit = errors.New("daily code limit reached")
	ErrSMSUnavailable = errors.New("sms delivery is unavailable")
	ErrInvalidCode    = errors.New("the code is wrong or has expired")

	vnMobilePattern = regexp.MustCompile(`^0[35789][0-9]{8}$`)
)

// SMSSender delivers a verification code to a 0xxxxxxxxx number.
type SMSSender interface {
	SendCode(ctx context.Context, phone, code string) error
}

// PhoneCode is one issued code; the number and the code are stored hashed.
type PhoneCode struct {
	UserID    uuid.UUID
	PhoneHash string
	CodeHash  string
	CreatedAt time.Time
	ExpiresAt time.Time
}

// SendStats is what the account and the number received in the last 24 hours.
type SendStats struct {
	UserCount, PhoneCount int
	LastSent              time.Time
}

// SetSMS enables real delivery; without it only development hands the code back.
func (s *Service) SetSMS(sender SMSSender) { s.sms = sender }

func normalizeMobile(raw string) (string, error) {
	phone := strings.NewReplacer(" ", "", ".", "", "-", "").Replace(raw)
	if rest, ok := strings.CutPrefix(phone, "+84"); ok {
		phone = "0" + rest
	}
	if !vnMobilePattern.MatchString(phone) {
		return "", ErrInvalidPhone
	}
	return phone, nil
}

// A garage's credit can be matched by phone, so it may only verify the number on file.
func (s *Service) checkPhoneOwner(ctx context.Context, userID uuid.UUID, phone string) error {
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return fmt.Errorf("load account: %w", err)
	}
	if u.Role != RoleGarage {
		return nil
	}
	if u.Phone == nil {
		return ErrPhoneLocked
	}
	if current, err := normalizeMobile(*u.Phone); err != nil || current != phone {
		return ErrPhoneLocked
	}
	return nil
}

// RequestPhoneCode sends a code; devCode is returned only in development without SMS.
func (s *Service) RequestPhoneCode(ctx context.Context, userID uuid.UUID, raw string, development bool) (devCode string, err error) {
	phone, err := normalizeMobile(raw)
	if err != nil {
		return "", err
	}
	if s.sms == nil && !development {
		return "", ErrSMSUnavailable
	}
	if err := s.checkPhoneOwner(ctx, userID, phone); err != nil {
		return "", err
	}
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", fmt.Errorf("generate code: %w", err)
	}
	code := fmt.Sprintf("%06d", n.Int64())
	now := time.Now().UTC()
	err = s.repo.CreatePhoneCode(ctx, PhoneCode{
		UserID: userID, PhoneHash: s.hashToken(phone), CodeHash: s.hashToken(userID.String() + ":" + code),
		CreatedAt: now, ExpiresAt: now.Add(phoneCodeTTL),
	}, func(st SendStats) error {
		if now.Sub(st.LastSent) < phoneCodeCooldown {
			return ErrCodeCooldown
		}
		if st.UserCount >= phoneCodeDailyCap || st.PhoneCount >= phoneCodeDailyCap {
			return ErrCodeDailyLimit
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	if s.sms == nil {
		return code, nil
	}
	if err := s.sms.SendCode(ctx, phone, code); err != nil {
		slog.Error("send phone code", "error", err)
		return "", ErrSMSUnavailable
	}
	return "", nil
}

// VerifyPhone spends one attempt on the latest code and records the number on success.
func (s *Service) VerifyPhone(ctx context.Context, userID uuid.UUID, raw, code string) error {
	phone, err := normalizeMobile(raw)
	if err != nil {
		return err
	}
	if err := s.checkPhoneOwner(ctx, userID, phone); err != nil {
		return err
	}
	ok, err := s.repo.UsePhoneCode(ctx, userID, s.hashToken(phone), s.hashToken(userID.String()+":"+strings.TrimSpace(code)), phoneCodeAttempts)
	if err != nil {
		return err
	}
	if !ok {
		return ErrInvalidCode
	}
	return s.repo.SetPhoneVerified(ctx, userID, phone)
}

// Short enough that a revoke reaches other instances quickly.
const activationCacheTTL = time.Minute

// Activated reports whether the account is activated; only "yes" is cached.
func (s *Service) Activated(ctx context.Context, userID uuid.UUID) (bool, error) {
	if until, ok := s.activated.Load(userID); ok && time.Now().Before(until.(time.Time)) {
		return true, nil
	}
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return false, fmt.Errorf("load account: %w", err)
	}
	if u.Activated {
		s.activated.Store(userID, time.Now().Add(activationCacheTTL))
	}
	return u.Activated, nil
}

// SetActivation lets an administrator activate or revoke by hand.
func (s *Service) SetActivation(ctx context.Context, userID uuid.UUID, activated bool) error {
	if err := s.repo.SetActivated(ctx, userID, activated); err != nil {
		return err
	}
	s.activated.Delete(userID)
	return nil
}
