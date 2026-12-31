package identity

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

var (
	ErrEmailNotVerified = errors.New("email address is not verified")
	ErrInvalidLink      = errors.New("verification link is invalid or expired")
)

const verificationTTL = 24 * time.Hour

type emailStore interface {
	EmailVerified(ctx context.Context, userID uuid.UUID) (bool, error)
	SetEmailVerified(ctx context.Context, userID uuid.UUID, verified bool) error
}

// SetEmailVerification turns the requirement on; send delivers the link to the new owner.
func (s *Service) SetEmailVerification(send func(to, link string) error, webURL string) {
	s.sendLink, s.webURL = send, strings.TrimRight(webURL, "/")
}

func (s *Service) verificationStore() (emailStore, bool) {
	store, ok := s.repo.(emailStore)
	return store, ok && s.sendLink != nil
}

func (s *Service) sign(payload string) string {
	mac := hmac.New(sha256.New, s.jwtSecret)
	mac.Write([]byte("verify-email:" + payload))
	return hex.EncodeToString(mac.Sum(nil))
}

func (s *Service) verificationToken(userID uuid.UUID, expires time.Time) string {
	payload := userID.String() + "|" + strconv.FormatInt(expires.Unix(), 10)
	return base64.RawURLEncoding.EncodeToString([]byte(payload)) + "." + s.sign(payload)
}

func (s *Service) mailLink(u *User) {
	link := s.webURL + "/xac-thuc-email?token=" + s.verificationToken(u.ID, time.Now().Add(verificationTTL))
	// The owner can ask for another link, so a failed send does not fail the sign-up.
	if err := s.sendLink(u.Email, link); err != nil {
		slog.Error("send verification email", "user_id", u.ID, "error", err)
	}
}

// RequireVerification marks a freshly signed-up account unverified and mails its link.
func (s *Service) RequireVerification(ctx context.Context, email string) (bool, error) {
	store, on := s.verificationStore()
	if !on {
		return false, nil
	}
	u, err := s.UserByEmail(ctx, email)
	if err != nil {
		return false, fmt.Errorf("load new account: %w", err)
	}
	if err := store.SetEmailVerified(ctx, u.ID, false); err != nil {
		return false, fmt.Errorf("mark email unverified: %w", err)
	}
	s.mailLink(u)
	return true, nil
}

// ResendVerification says nothing about whether the account exists.
func (s *Service) ResendVerification(ctx context.Context, email string) error {
	store, on := s.verificationStore()
	if !on {
		return nil
	}
	u, err := s.UserByEmail(ctx, email)
	if errors.Is(err, ErrUserNotFound) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("load account: %w", err)
	}
	verified, err := store.EmailVerified(ctx, u.ID)
	if err != nil || verified {
		return err
	}
	s.mailLink(u)
	return nil
}

// VerifyEmail accepts an unexpired link signed by this server.
func (s *Service) VerifyEmail(ctx context.Context, token string) error {
	store, on := s.verificationStore()
	encoded, signature, ok := strings.Cut(token, ".")
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if !on || !ok || err != nil || !hmac.Equal([]byte(signature), []byte(s.sign(string(raw)))) {
		return ErrInvalidLink
	}
	id, expiry, _ := strings.Cut(string(raw), "|")
	userID, idErr := uuid.Parse(id)
	until, timeErr := strconv.ParseInt(expiry, 10, 64)
	if idErr != nil || timeErr != nil || time.Now().Unix() > until {
		return ErrInvalidLink
	}
	return store.SetEmailVerified(ctx, userID, true)
}

func (s *Service) checkVerified(ctx context.Context, userID uuid.UUID) error {
	store, on := s.verificationStore()
	if !on {
		return nil
	}
	verified, err := store.EmailVerified(ctx, userID)
	if err != nil {
		return fmt.Errorf("check email verification: %w", err)
	}
	if !verified {
		return ErrEmailNotVerified
	}
	return nil
}
