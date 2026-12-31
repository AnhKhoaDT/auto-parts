package identity

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestVerificationTokenRejectsTamperingAndExpiry(t *testing.T) {
	s := NewService(nil, "a-test-secret-of-at-least-32-characters", "another-test-secret-32-characters!!")
	s.SetEmailVerification(func(string, string) error { return nil }, "http://web")
	ctx := context.Background()
	id := uuid.New()
	for name, token := range map[string]string{
		"expired":  s.verificationToken(id, time.Now().Add(-time.Minute)),
		"tampered": s.verificationToken(id, time.Now().Add(time.Hour)) + "0",
		"empty":    "",
	} {
		if err := s.VerifyEmail(ctx, token); !errors.Is(err, ErrInvalidLink) {
			t.Errorf("%s token: got %v, want ErrInvalidLink", name, err)
		}
	}
}
