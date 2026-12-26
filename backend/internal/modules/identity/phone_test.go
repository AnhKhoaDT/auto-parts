package identity

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

type mockPhoneCode struct {
	PhoneCode
	attempts int
	used     bool
}

func (m *mockRepo) CreatePhoneCode(_ context.Context, c PhoneCode, allow func(SendStats) error) error {
	var st SendStats
	for _, old := range m.phoneCodes {
		if old.UserID != c.UserID && old.PhoneHash != c.PhoneHash {
			continue
		}
		if old.UserID == c.UserID {
			st.UserCount++
		}
		if old.PhoneHash == c.PhoneHash {
			st.PhoneCount++
		}
		if old.CreatedAt.After(st.LastSent) {
			st.LastSent = old.CreatedAt
		}
	}
	if err := allow(st); err != nil {
		return err
	}
	m.phoneCodes = append(m.phoneCodes, &mockPhoneCode{PhoneCode: c})
	return nil
}

func (m *mockRepo) UsePhoneCode(_ context.Context, userID uuid.UUID, phoneHash, codeHash string, maxAttempts int) (bool, error) {
	for i := len(m.phoneCodes) - 1; i >= 0; i-- {
		c := m.phoneCodes[i]
		if c.UserID != userID {
			continue
		}
		if c.PhoneHash != phoneHash || c.used || time.Now().After(c.ExpiresAt) || c.attempts >= maxAttempts {
			return false, nil
		}
		c.attempts++
		c.used = c.CodeHash == codeHash
		return c.used, nil
	}
	return false, nil
}

func (m *mockRepo) SetPhoneVerified(_ context.Context, id uuid.UUID, phone string) error {
	m.usersByID[id].Phone, m.usersByID[id].Activated = &phone, true
	return nil
}

func (m *mockRepo) SetActivated(_ context.Context, id uuid.UUID, activated bool) error {
	m.usersByID[id].Activated = activated
	return nil
}

// age moves earlier sends into the past so the cooldown no longer applies.
func (m *mockRepo) age(d time.Duration) {
	for _, c := range m.phoneCodes {
		c.CreatedAt = c.CreatedAt.Add(-d)
	}
}

func TestPhoneCodeRules(t *testing.T) {
	svc, repo, tokens := newAccount(t)
	ctx, id := context.Background(), tokens.User.ID

	if _, err := svc.RequestPhoneCode(ctx, id, "02838221234", true); !errors.Is(err, ErrInvalidPhone) {
		t.Fatalf("landline accepted: %v", err)
	}
	if _, err := svc.RequestPhoneCode(ctx, id, "0901234567", false); !errors.Is(err, ErrSMSUnavailable) {
		t.Fatalf("production without SMS must refuse: %v", err)
	}
	code, err := svc.RequestPhoneCode(ctx, id, "+84901234567", true)
	if err != nil || len(code) != 6 {
		t.Fatalf("no dev code: %q %v", code, err)
	}
	if _, err := svc.RequestPhoneCode(ctx, id, "0901234567", true); !errors.Is(err, ErrCodeCooldown) {
		t.Fatalf("cooldown ignored: %v", err)
	}
	wrong := "000000"
	if code == wrong {
		wrong = "000001"
	}
	for range phoneCodeAttempts {
		if err := svc.VerifyPhone(ctx, id, "0901234567", wrong); !errors.Is(err, ErrInvalidCode) {
			t.Fatalf("wrong code: %v", err)
		}
	}
	if err := svc.VerifyPhone(ctx, id, "0901234567", code); !errors.Is(err, ErrInvalidCode) {
		t.Fatalf("attempt limit ignored: %v", err)
	}

	for range phoneCodeDailyCap - 1 {
		repo.age(2 * time.Minute)
		if code, err = svc.RequestPhoneCode(ctx, id, "0901234567", true); err != nil {
			t.Fatal(err)
		}
	}
	repo.age(2 * time.Minute)
	if _, err := svc.RequestPhoneCode(ctx, id, "0912345678", true); !errors.Is(err, ErrCodeDailyLimit) {
		t.Fatalf("per-user cap ignored: %v", err)
	}
	other, err := svc.Register(ctx, RegisterInput{Email: "c@example.com", Password: oldPassword, FullName: "C D", AcceptTerms: true})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.RequestPhoneCode(ctx, other.User.ID, "0901234567", true); !errors.Is(err, ErrCodeDailyLimit) {
		t.Fatalf("per-phone cap ignored: %v", err)
	}

	if err := svc.VerifyPhone(ctx, id, "0912345678", code); !errors.Is(err, ErrInvalidCode) {
		t.Fatalf("code used for another number: %v", err)
	}
	if err := svc.VerifyPhone(ctx, id, "0901234567", code); err != nil {
		t.Fatal(err)
	}
	if ok, _ := svc.Activated(ctx, id); !ok {
		t.Fatal("not activated")
	}
	if u, err := svc.UpdateProfile(ctx, id, "Nguyen Van A", "0912345678"); err != nil || !u.Activated {
		t.Fatalf("activation is one-time: %+v %v", u, err)
	}
	// A revoke must beat the cached answer.
	if err := svc.SetActivation(ctx, id, false); err != nil {
		t.Fatal(err)
	}
	if ok, _ := svc.Activated(ctx, id); ok {
		t.Fatal("revoked account still passes")
	}
}
