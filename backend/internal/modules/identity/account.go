package identity

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

// PolicyVersion is the terms and privacy text accepted at sign-up; bump it when that text changes.
const PolicyVersion = "2026-12-25"

const deletedName = "Tài khoản đã xóa"

var (
	ErrConsentRequired = errors.New("the terms and privacy policy must be accepted")
	ErrWrongPassword   = errors.New("current password is incorrect")
	ErrAdminDeletion   = errors.New("administrator accounts cannot delete themselves")
	ErrPhoneLocked     = errors.New("the phone of a partner garage is changed by the administrator")
)

// DeletionRule blocks account deletion with Code while Blocks reports true.
type DeletionRule struct {
	Code   string
	Blocks func(ctx context.Context, userID uuid.UUID) (bool, error)
}

// DeletionBlockedError names the unfinished business that keeps an account open.
type DeletionBlockedError struct{ Code string }

func (e DeletionBlockedError) Error() string { return "account deletion blocked: " + e.Code }

// Eraser removes one module's personal data; it must be safe to run again.
type Eraser func(ctx context.Context, userID uuid.UUID) error

// SetAccountDeletion wires the checks and cleanups owned by other modules.
func (s *Service) SetAccountDeletion(rules []DeletionRule, erasers []Eraser) {
	s.deletionRules, s.erasers = rules, erasers
}

// RecordConsent stores acceptance for accounts created outside Register.
func (s *Service) RecordConsent(ctx context.Context, userID uuid.UUID) error {
	return s.repo.RecordConsent(ctx, userID, PolicyVersion)
}

func (s *Service) verifyPassword(ctx context.Context, userID uuid.UUID, password string) (*User, error) {
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("load account: %w", err)
	}
	// GetByID need not carry the hash, so it is read by email.
	full, err := s.repo.GetByEmail(ctx, u.Email)
	if err != nil {
		return nil, fmt.Errorf("load credentials: %w", err)
	}
	if !full.IsActive || bcrypt.CompareHashAndPassword([]byte(full.PasswordHash), []byte(password)) != nil {
		return nil, ErrWrongPassword
	}
	return full, nil
}

// ChangePassword ends every session and returns a fresh one for the calling portal.
func (s *Service) ChangePassword(ctx context.Context, userID uuid.UUID, current, next, audience string) (*AuthTokens, error) {
	if len(next) < 8 || len(next) > 72 {
		return nil, ErrWeakPassword
	}
	u, err := s.verifyPassword(ctx, userID, current)
	if err != nil {
		return nil, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(next), 12)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}
	if err := s.repo.UpdatePasswordHash(ctx, userID, string(hash)); err != nil {
		return nil, fmt.Errorf("save password: %w", err)
	}
	if err := s.repo.RevokeAllRefreshTokens(ctx, userID); err != nil {
		return nil, err
	}
	return s.generateTokens(ctx, u, audience)
}

// UpdateProfile changes the caller's own name and phone.
func (s *Service) UpdateProfile(ctx context.Context, userID uuid.UUID, fullName, phone string) (*User, error) {
	fullName, phone = strings.TrimSpace(fullName), strings.ReplaceAll(strings.TrimSpace(phone), " ", "")
	for _, err := range []error{validateFullName(fullName), validatePhone(&phone)} {
		if err != nil {
			return nil, err
		}
	}
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("load account: %w", err)
	}
	var saved *string
	if phone != "" {
		saved = &phone
	}
	// A garage's credit line can be matched by phone, so members cannot move it to another number.
	current := ""
	if u.Phone != nil {
		current = strings.ReplaceAll(*u.Phone, " ", "")
	}
	if u.Role == RoleGarage && current != phone {
		return nil, ErrPhoneLocked
	}
	if err := s.repo.UpdateOwnProfile(ctx, userID, fullName, saved); err != nil {
		return nil, err
	}
	u.FullName, u.Phone = fullName, saved
	return u, nil
}

// DeleteAccount anonymizes the account once nothing is unfinished; order records are kept.
func (s *Service) DeleteAccount(ctx context.Context, userID uuid.UUID, password string) error {
	u, err := s.verifyPassword(ctx, userID, password)
	if err != nil {
		return err
	}
	if u.Role == RoleAdmin {
		return ErrAdminDeletion
	}
	// shortcut: checks and erasure are not one transaction; lock per account if a race ever matters.
	for _, rule := range s.deletionRules {
		blocked, err := rule.Blocks(ctx, userID)
		if err != nil {
			return fmt.Errorf("check %s: %w", rule.Code, err)
		}
		if blocked {
			return DeletionBlockedError{Code: rule.Code}
		}
	}
	// The account is disabled last, so a failed cleanup can simply be retried.
	for _, erase := range s.erasers {
		if err := erase(ctx, userID); err != nil {
			return fmt.Errorf("erase account data: %w", err)
		}
	}
	return s.repo.AnonymizeUser(ctx, userID, "deleted-"+userID.String()+"@deleted.invalid", deletedName)
}
