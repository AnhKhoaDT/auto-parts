package identity

import (
	"context"
	"errors"
	"testing"

	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
)

const oldPassword = "Password123!"

func newAccount(t *testing.T) (*Service, *mockRepo, *AuthTokens) {
	t.Helper()
	repo := newMockRepo()
	svc := NewService(repo, "test-jwt-secret-32-bytes-long-000", "test-refresh-secret-32-bytes-000")
	tokens, err := svc.Register(context.Background(), RegisterInput{
		Email: "a@example.com", Password: oldPassword, FullName: "Nguyen Van A", AcceptTerms: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	return svc, repo, tokens
}

func TestRegisterRequiresConsent(t *testing.T) {
	svc := NewService(newMockRepo(), "test-jwt-secret-32-bytes-long-000", "test-refresh-secret-32-bytes-000")
	_, err := svc.Register(context.Background(), RegisterInput{Email: "b@example.com", Password: oldPassword, FullName: "B C"})
	if !errors.Is(err, ErrConsentRequired) {
		t.Fatalf("expected consent error, got %v", err)
	}
}

func TestChangePassword(t *testing.T) {
	svc, _, old := newAccount(t)
	ctx, id := context.Background(), old.User.ID
	if _, err := svc.ChangePassword(ctx, id, "wrong", "NewPassword123!", authz.AudienceWeb); !errors.Is(err, ErrWrongPassword) {
		t.Fatalf("wrong password accepted: %v", err)
	}
	if _, err := svc.ChangePassword(ctx, id, oldPassword, "short", authz.AudienceWeb); !errors.Is(err, ErrWeakPassword) {
		t.Fatalf("weak password accepted: %v", err)
	}
	fresh, err := svc.ChangePassword(ctx, id, oldPassword, "NewPassword123!", authz.AudienceWeb)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Refresh(ctx, old.RefreshToken, authz.AudienceWeb); err == nil {
		t.Fatal("older session survived")
	}
	if _, err := svc.Refresh(ctx, fresh.RefreshToken, authz.AudienceWeb); err != nil {
		t.Fatalf("new session rejected: %v", err)
	}
}

func TestDeleteAccount(t *testing.T) {
	svc, repo, tokens := newAccount(t)
	ctx, id := context.Background(), tokens.User.ID
	open, erased := true, 0
	svc.SetAccountDeletion(
		[]DeletionRule{{Code: "ERR_ACCOUNT_OPEN_ORDERS", Blocks: func(context.Context, uuid.UUID) (bool, error) { return open, nil }}},
		[]Eraser{func(context.Context, uuid.UUID) error { erased++; return nil }},
	)

	if err := svc.DeleteAccount(ctx, id, "wrong"); !errors.Is(err, ErrWrongPassword) {
		t.Fatalf("wrong password accepted: %v", err)
	}
	var blocked DeletionBlockedError
	if err := svc.DeleteAccount(ctx, id, oldPassword); !errors.As(err, &blocked) || blocked.Code != "ERR_ACCOUNT_OPEN_ORDERS" {
		t.Fatalf("expected block, got %v", err)
	}
	if erased != 0 || !repo.usersByID[id].IsActive {
		t.Fatal("a blocked deletion must change nothing")
	}

	open = false
	if err := svc.DeleteAccount(ctx, id, oldPassword); err != nil {
		t.Fatal(err)
	}
	u := repo.usersByID[id]
	if erased != 1 || u.IsActive || u.Email == "a@example.com" || u.FullName == "Nguyen Van A" || u.Phone != nil {
		t.Fatalf("not anonymized: %+v", u)
	}
	if _, err := svc.Login(ctx, LoginInput{Email: "a@example.com", Password: oldPassword}); err == nil {
		t.Fatal("deleted account can still sign in")
	}
}

func TestAdminCannotDeleteSelf(t *testing.T) {
	svc, repo, tokens := newAccount(t)
	repo.usersByEmail["a@example.com"].Role = RoleAdmin
	if err := svc.DeleteAccount(context.Background(), tokens.User.ID, oldPassword); !errors.Is(err, ErrAdminDeletion) {
		t.Fatalf("expected admin refusal, got %v", err)
	}
}

func TestGaragePhoneIsLocked(t *testing.T) {
	svc, repo, tokens := newAccount(t)
	repo.usersByID[tokens.User.ID].Role = RoleGarage
	_, err := svc.UpdateProfile(context.Background(), tokens.User.ID, "Nguyen Van A", "0901234567")
	if !errors.Is(err, ErrPhoneLocked) {
		t.Fatalf("expected locked phone, got %v", err)
	}
}
