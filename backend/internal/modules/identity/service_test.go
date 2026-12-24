package identity

import (
	"context"
	"errors"
	"testing"
	"time"

	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
)

type mockRepo struct {
	usersByEmail map[string]*User
	usersByID    map[uuid.UUID]*User
	tokens       map[string]*RefreshToken
	otps         []*PasswordResetOTP
}

func newMockRepo() *mockRepo {
	return &mockRepo{
		usersByEmail: make(map[string]*User),
		usersByID:    make(map[uuid.UUID]*User),
		tokens:       make(map[string]*RefreshToken),
	}
}

func (m *mockRepo) CreateUser(_ context.Context, u *User) error {
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	cp := *u
	m.usersByEmail[cp.Email] = &cp
	m.usersByID[cp.ID] = &cp
	return nil
}

func (m *mockRepo) GetByEmail(_ context.Context, email string) (*User, error) {
	u, ok := m.usersByEmail[email]
	if !ok {
		return nil, ErrUserNotFound
	}
	cp := *u
	return &cp, nil
}

func (m *mockRepo) GetByID(_ context.Context, id uuid.UUID) (*User, error) {
	u, ok := m.usersByID[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	cp := *u
	return &cp, nil
}

func (m *mockRepo) CreateRefreshToken(_ context.Context, t *RefreshToken) error {
	cp := *t
	m.tokens[cp.TokenHash] = &cp
	return nil
}

func (m *mockRepo) ConsumeRefreshToken(_ context.Context, tokenHash, audience string) (uuid.UUID, error) {
	t, ok := m.tokens[tokenHash]
	if !ok || t.Audience != audience || t.RevokedAt != nil || time.Now().UTC().After(t.ExpiresAt) {
		return uuid.Nil, ErrTokenNotFound
	}
	now := time.Now().UTC()
	t.RevokedAt = &now
	return t.UserID, nil
}

func (m *mockRepo) RevokeRefreshTokenByHash(_ context.Context, tokenHash string) error {
	if t, ok := m.tokens[tokenHash]; ok {
		now := time.Now().UTC()
		t.RevokedAt = &now
	}
	return nil
}

func (m *mockRepo) ListUsers(_ context.Context, _, _, _ string, page, limit int) (*PaginatedUsers, error) {
	return &PaginatedUsers{Items: []User{}, Page: page, Limit: limit}, nil
}

func (m *mockRepo) AdminUpdateUser(_ context.Context, id uuid.UUID, in AdminUpdateUserInput) (*User, error) {
	u, ok := m.usersByID[id]
	if !ok {
		return nil, ErrUserNotFound
	}
	if in.Role != nil {
		u.Role = *in.Role
	}
	if in.IsActive != nil {
		u.IsActive = *in.IsActive
	}
	cp := *u
	return &cp, nil
}

func (m *mockRepo) UpdatePasswordHash(_ context.Context, id uuid.UUID, hash string) error {
	u, ok := m.usersByID[id]
	if !ok {
		return ErrUserNotFound
	}
	u.PasswordHash = hash
	return nil
}

func (m *mockRepo) CreateResetOTP(_ context.Context, o *PasswordResetOTP) error {
	cp := *o
	m.otps = append(m.otps, &cp)
	return nil
}

func (m *mockRepo) UpdateResetOTPDelivery(_ context.Context, id uuid.UUID, deliveryStatus string, deliveryErr *string) error {
	for _, o := range m.otps {
		if o.ID == id {
			o.DeliveryStatus = deliveryStatus
			o.DeliveryError = deliveryErr
		}
	}
	return nil
}

func (m *mockRepo) ExpirePendingOTPs(_ context.Context, email string) error {
	for _, o := range m.otps {
		if o.Email == email && o.Status == "PENDING" {
			o.Status = "EXPIRED"
		}
	}
	return nil
}

func (m *mockRepo) GetLatestPendingOTP(_ context.Context, email string) (*PasswordResetOTP, error) {
	for i := len(m.otps) - 1; i >= 0; i-- {
		if m.otps[i].Email == email && m.otps[i].Status == "PENDING" {
			cp := *m.otps[i]
			return &cp, nil
		}
	}
	return nil, nil
}

func (m *mockRepo) IncrementOTPAttempts(_ context.Context, id uuid.UUID) error {
	for _, o := range m.otps {
		if o.ID == id {
			o.Attempts++
		}
	}
	return nil
}

func (m *mockRepo) MarkOTPUsed(_ context.Context, id uuid.UUID) error {
	now := time.Now().UTC()
	for _, o := range m.otps {
		if o.ID == id {
			o.Status = "USED"
			o.UsedAt = &now
		}
	}
	return nil
}

func (m *mockRepo) ListResetOTPs(_ context.Context, _, _, _, _ string, page, limit int) (*PaginatedOTPs, error) {
	return &PaginatedOTPs{Items: []PasswordResetOTP{}, Page: page, Limit: limit}, nil
}

func TestRegisterLoginAndPasswordResetOTP(t *testing.T) {
	ctx := context.Background()
	svc := NewService(newMockRepo(), "test-jwt-secret", "test-refresh-secret")

	tokens, err := svc.Register(ctx, RegisterInput{
		Email:    "customer@example.com",
		Password: "Password123!",
		FullName: "Nguyen Van A",
	})
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}
	if tokens.AccessToken == "" {
		t.Fatal("expected non-empty access token")
	}

	code, err := svc.RequestPasswordReset(ctx, "customer@example.com")
	if err != nil || len(code) != 6 {
		t.Fatalf("expected 6-digit OTP, got code=%q err=%v", code, err)
	}

	if err := svc.VerifyAndResetPassword(ctx, "customer@example.com", "000000", "NewPassword123!"); !errors.Is(err, ErrInvalidOTP) {
		t.Fatalf("expected ErrInvalidOTP on wrong code, got %v", err)
	}

	if err := svc.VerifyAndResetPassword(ctx, "customer@example.com", code, "NewPassword123!"); err != nil {
		t.Fatalf("VerifyAndResetPassword failed: %v", err)
	}

	if _, err := svc.Login(ctx, LoginInput{Email: "customer@example.com", Password: "NewPassword123!"}); err != nil {
		t.Fatalf("Login with new password failed: %v", err)
	}
}

func TestAdminUpdateUserGuardsSelfLockAndDemote(t *testing.T) {
	ctx := context.Background()
	svc := NewService(newMockRepo(), "test-jwt-secret", "test-refresh-secret")
	adminID := uuid.New()
	inactive := false
	demote := RoleCustomer

	if _, err := svc.AdminUpdateUser(ctx, adminID, adminID, AdminUpdateUserInput{IsActive: &inactive}); err == nil {
		t.Fatal("expected error when admin attempts to lock own account")
	}
	if _, err := svc.AdminUpdateUser(ctx, adminID, adminID, AdminUpdateUserInput{Role: &demote}); err == nil {
		t.Fatal("expected error when admin attempts to demote own role")
	}
}

func TestRefreshTokenStaysInItsPortalAndDiesOnLogout(t *testing.T) {
	ctx := context.Background()
	svc := NewService(newMockRepo(), "test-jwt-secret", "test-refresh-secret")
	tokens, err := svc.Register(ctx, RegisterInput{Email: "a@example.com", Password: "Password123!", FullName: "Nguyen Van A"})
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}

	if _, err := svc.Refresh(ctx, tokens.RefreshToken, authz.AudienceAdmin); err == nil {
		t.Fatal("web token must not open an admin session")
	}
	rotated, err := svc.Refresh(ctx, tokens.RefreshToken, authz.AudienceWeb)
	if err != nil {
		t.Fatalf("Refresh failed: %v", err)
	}
	if _, err := svc.Refresh(ctx, tokens.RefreshToken, authz.AudienceWeb); err == nil {
		t.Fatal("a rotated token must not work twice")
	}
	if err := svc.Logout(ctx, rotated.RefreshToken); err != nil {
		t.Fatalf("Logout failed: %v", err)
	}
	if _, err := svc.Refresh(ctx, rotated.RefreshToken, authz.AudienceWeb); err == nil {
		t.Fatal("token must not work after logout")
	}

	seller, err := svc.StartSession(ctx, &User{ID: rotated.User.ID, Role: RoleGarage}, authz.AudienceSeller)
	if err != nil || seller.User.Role != RoleSeller {
		t.Fatalf("seller session must carry the SELLER role, got %v err=%v", seller, err)
	}
}
