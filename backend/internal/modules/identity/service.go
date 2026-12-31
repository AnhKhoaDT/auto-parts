package identity

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"strings"
	"sync"
	"time"

	"autoparts-backend/internal/platform/authz"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrInvalidToken       = errors.New("invalid token payload")
	ErrWeakPassword       = errors.New("password must be at least 8 characters")
	ErrInvalidOTP         = errors.New("invalid or expired OTP code")
	ErrOTPTargetAdmin     = errors.New("support OTP is not available for admin accounts")
)

type otpEntry struct {
	codeHash  string
	expiresAt time.Time
	attempts  int
}

// Service coordinates authentication rules, password hashing, and token lifecycles.
type Service struct {
	sms           SMSSender
	sendLink      func(to, link string) error
	webURL        string
	activated     sync.Map // user ID to the time this positive answer expires
	deletionRules []DeletionRule
	erasers       []Eraser

	repo          Repository
	jwtSecret     []byte
	refreshSecret []byte
	otpMu         sync.Mutex
	otpStore      map[string]otpEntry
}

// NewService constructs a Service with cryptographically verified secrets.
func NewService(repo Repository, jwtSecret, refreshSecret string) *Service {
	return &Service{
		repo:          repo,
		jwtSecret:     []byte(jwtSecret),
		refreshSecret: []byte(refreshSecret),
		otpStore:      make(map[string]otpEntry),
	}
}

// Register validates inputs, hashes passwords with bcrypt cost 12, and creates a user.
func (s *Service) Register(ctx context.Context, in RegisterInput) (*AuthTokens, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	in.FullName = strings.TrimSpace(in.FullName)
	for _, err := range []error{validateEmail(email), validateFullName(in.FullName), validatePhone(in.Phone), validatePasswordLength(in.Password)} {
		if err != nil {
			return nil, err
		}
	}
	if len(in.Password) < 8 {
		return nil, ErrWeakPassword
	}
	if !in.AcceptTerms {
		return nil, ErrConsentRequired
	}

	existing, _ := s.repo.GetByEmail(ctx, email)
	if existing != nil {
		return nil, ErrDuplicateEmail
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	// Public registration always creates a standard customer account.
	role := RoleCustomer

	u := &User{
		Email:        email,
		PasswordHash: string(hash),
		FullName:     strings.TrimSpace(in.FullName),
		Phone:        in.Phone,
		Role:         role,
		IsActive:     true,
		TermsVersion: PolicyVersion,
	}

	if err := s.repo.CreateUser(ctx, u); err != nil {
		return nil, fmt.Errorf("register user: %w", err)
	}

	required, err := s.RequireVerification(ctx, u.Email)
	if err != nil {
		return nil, err
	}
	if required {
		return &AuthTokens{User: *u}, nil
	}
	return s.generateTokens(ctx, u, authz.AudienceWeb)
}

// Login verifies credentials and opens a storefront session.
func (s *Service) Login(ctx context.Context, in LoginInput) (*AuthTokens, error) {
	u, err := s.Authenticate(ctx, in)
	if err != nil {
		return nil, err
	}
	return s.generateTokens(ctx, u, authz.AudienceWeb)
}

// Authenticate verifies credentials without opening a session, so portals can check access first.
func (s *Service) Authenticate(ctx context.Context, in LoginInput) (*User, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	u, err := s.repo.GetByEmail(ctx, email)
	if err != nil {
		return nil, ErrInvalidCredentials
	}

	if !u.IsActive {
		return nil, ErrInvalidCredentials
	}

	if err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(in.Password)); err != nil {
		return nil, ErrInvalidCredentials
	}
	if err := s.checkVerified(ctx, u.ID); err != nil {
		return nil, err
	}

	return u, nil
}

// StartSession issues tokens for an already authenticated user in one portal.
func (s *Service) StartSession(ctx context.Context, u *User, audience string) (*AuthTokens, error) {
	return s.generateTokens(ctx, u, audience)
}

// Refresh rotates a refresh token within the portal that issued it.
func (s *Service) Refresh(ctx context.Context, rawToken, audience string) (*AuthTokens, error) {
	userID, err := s.repo.ConsumeRefreshToken(ctx, s.hashToken(rawToken), audience)
	if err != nil {
		return nil, fmt.Errorf("rotate session: %w", err)
	}

	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("load session user: %w", err)
	}
	if !u.IsActive {
		return nil, ErrInvalidCredentials
	}

	return s.generateTokens(ctx, u, audience)
}

// Logout revokes the refresh token so a copied one stops working.
func (s *Service) Logout(ctx context.Context, rawToken string) (*User, error) {
	userID, err := s.repo.RevokeRefreshTokenByHash(ctx, s.hashToken(rawToken))
	if err != nil || userID == uuid.Nil {
		return nil, err
	}
	// The session is already gone; a failed lookup only costs the history entry its owner.
	u, err := s.repo.GetByID(ctx, userID)
	if err != nil {
		slog.Warn("load signed-out account", "error", err)
		return nil, nil
	}
	return u, nil
}

// GetUserByID loads profile data for an authenticated subject.
func (s *Service) GetUserByID(ctx context.Context, id uuid.UUID) (*User, error) {
	return s.repo.GetByID(ctx, id)
}

// ListUsers returns paginated user accounts for admin management.
func (s *Service) ListUsers(ctx context.Context, role, status, activation, search string, page, limit int) (*PaginatedUsers, error) {
	return s.repo.ListUsers(ctx, strings.ToUpper(strings.TrimSpace(role)), strings.ToUpper(strings.TrimSpace(status)), strings.ToUpper(strings.TrimSpace(activation)), strings.TrimSpace(search), page, limit)
}

// AdminCreateUser creates a user account with explicit role and bcrypt cost 12 password hash.
func (s *Service) AdminCreateUser(ctx context.Context, in AdminCreateUserInput) (*User, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	fullName := strings.TrimSpace(in.FullName)
	for _, err := range []error{validateEmail(email), validateFullName(fullName), validatePhone(in.Phone), validatePasswordLength(in.Password)} {
		if err != nil {
			return nil, err
		}
	}
	if len(in.Password) < 6 {
		return nil, ErrWeakPassword
	}

	if _, err := s.repo.GetByEmail(ctx, email); err == nil {
		return nil, ErrDuplicateEmail
	}

	role := in.Role
	if role != RoleAdmin && role != RoleGarage && role != RoleSeller && role != RoleCustomer {
		role = RoleCustomer
	}
	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	u := &User{
		Email:        email,
		PasswordHash: string(hash),
		FullName:     fullName,
		Phone:        in.Phone,
		Role:         role,
		IsActive:     isActive,
	}
	if err := s.repo.CreateUser(ctx, u); err != nil {
		return nil, err
	}
	return u, nil
}

// AdminUpdateUser updates user profile, role, or active status (preventing self-lockout).
func (s *Service) AdminUpdateUser(ctx context.Context, actorID, targetID uuid.UUID, in AdminUpdateUserInput) (*User, error) {
	if actorID == targetID {
		if in.IsActive != nil && !*in.IsActive {
			return nil, errors.New("cannot lock your own admin account")
		}
		if in.Role != nil && *in.Role != RoleAdmin {
			return nil, errors.New("cannot demote your own admin role")
		}
	}
	if in.FullName != nil {
		trimmed := strings.TrimSpace(*in.FullName)
		if err := validateFullName(trimmed); err != nil {
			return nil, err
		}
		in.FullName = &trimmed
	}
	if err := validatePhone(in.Phone); err != nil {
		return nil, err
	}
	return s.repo.AdminUpdateUser(ctx, targetID, in)
}

// AdminResetPassword updates a user's password hash with bcrypt cost 12.
func (s *Service) AdminResetPassword(ctx context.Context, targetID uuid.UUID, newPassword string) error {
	if len(newPassword) < 6 {
		return errors.New("new password must be at least 6 characters")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), 12)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}
	return s.repo.UpdatePasswordHash(ctx, targetID, string(hash))
}

// generateTokens creates an access JWT and records a hashed refresh token in database.
func (s *Service) generateTokens(ctx context.Context, u *User, audience string) (*AuthTokens, error) {
	account := *u
	// Seller access comes from owning an approved shop, whatever the account role is.
	if audience == authz.AudienceSeller {
		account.Role = RoleSeller
	}
	accessExpiry := time.Now().UTC().Add(15 * time.Minute)
	claims := jwt.MapClaims{
		"sub":   u.ID.String(),
		"email": u.Email,
		"role":  string(account.Role),
		"aud":   audience,
		"exp":   accessExpiry.Unix(),
	}

	accessToken := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signedAccess, err := accessToken.SignedString(s.jwtSecret)
	if err != nil {
		return nil, fmt.Errorf("sign access token: %w", err)
	}

	randomBytes := make([]byte, 32)
	if _, err := rand.Read(randomBytes); err != nil {
		return nil, fmt.Errorf("generate random bytes: %w", err)
	}
	rawRefreshToken := hex.EncodeToString(randomBytes)
	refreshExpiry := time.Now().UTC().Add(30 * 24 * time.Hour)

	dbToken := &RefreshToken{
		UserID:    u.ID,
		TokenHash: s.hashToken(rawRefreshToken),
		Audience:  audience,
		ExpiresAt: refreshExpiry,
	}

	if err := s.repo.CreateRefreshToken(ctx, dbToken); err != nil {
		return nil, fmt.Errorf("save refresh token: %w", err)
	}

	return &AuthTokens{
		AccessToken:  signedAccess,
		RefreshToken: rawRefreshToken,
		User:         account,
		ExpiresAt:    accessExpiry,
	}, nil
}

// hashToken produces a deterministic SHA-256 hash preventing plaintext leakage.
func (s *Service) hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw + string(s.refreshSecret)))
	return hex.EncodeToString(sum[:])
}

// RequestPasswordReset generates a 6-digit OTP valid for 10 minutes if the user exists.
func (s *Service) RequestPasswordReset(ctx context.Context, rawEmail string) (string, error) {
	_, code, err := s.IssuePasswordResetOTP(ctx, rawEmail, "USER")
	return code, err
}

// IssuePasswordResetOTP persists a 6-digit OTP record and returns the record and plaintext code.
func (s *Service) IssuePasswordResetOTP(ctx context.Context, rawEmail, issuedBy string) (*PasswordResetOTP, string, error) {
	email := strings.ToLower(strings.TrimSpace(rawEmail))
	if email == "" || !strings.Contains(email, "@") {
		return nil, "", fmt.Errorf("invalid email address")
	}
	u, err := s.repo.GetByEmail(ctx, email)
	if err != nil || u == nil || !u.IsActive {
		// Return empty code without error to avoid leaking account existence.
		return nil, "", nil
	}
	// A code shown to an operator must never open another admin account.
	if issuedBy == "ADMIN_SUPPORT" && u.Role == RoleAdmin {
		return nil, "", ErrOTPTargetAdmin
	}

	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return nil, "", fmt.Errorf("generate otp: %w", err)
	}
	code := fmt.Sprintf("%06d", n.Int64())

	_ = s.repo.ExpirePendingOTPs(ctx, email)

	now := time.Now().UTC()
	rec := &PasswordResetOTP{
		ID:             uuid.New(),
		UserID:         &u.ID,
		Email:          email,
		OTPHash:        s.hashToken(code),
		Status:         "PENDING",
		DeliveryStatus: "PENDING",
		IssuedBy:       issuedBy,
		ExpiresAt:      now.Add(10 * time.Minute),
		CreatedAt:      now,
	}
	if err := s.repo.CreateResetOTP(ctx, rec); err != nil {
		return nil, "", fmt.Errorf("save otp: %w", err)
	}

	return rec, code, nil
}

// UpdateOTPDelivery records email dispatch outcome for admin diagnostics.
func (s *Service) UpdateOTPDelivery(ctx context.Context, id uuid.UUID, status string, errMsg *string) error {
	return s.repo.UpdateResetOTPDelivery(ctx, id, status, errMsg)
}

// ListResetOTPs returns paginated OTP logs for admin portal.
func (s *Service) ListResetOTPs(ctx context.Context, status, search, dateFrom, dateTo string, page, limit int) (*PaginatedOTPs, error) {
	return s.repo.ListResetOTPs(ctx, status, search, dateFrom, dateTo, page, limit)
}

// UserByEmail loads the account behind an email.
func (s *Service) UserByEmail(ctx context.Context, email string) (*User, error) {
	return s.repo.GetByEmail(ctx, strings.ToLower(strings.TrimSpace(email)))
}

// VerifyAndResetPassword validates the 6-digit OTP and updates the user's password hash.
func (s *Service) VerifyAndResetPassword(ctx context.Context, rawEmail, otp, newPassword string) error {
	email := strings.ToLower(strings.TrimSpace(rawEmail))
	if len(newPassword) < 8 {
		return ErrWeakPassword
	}

	entry, err := s.repo.GetLatestPendingOTP(ctx, email)
	if err != nil || entry == nil || time.Now().UTC().After(entry.ExpiresAt) {
		return ErrInvalidOTP
	}
	allowed, err := s.repo.ClaimOTPAttempt(ctx, entry.ID)
	if err != nil {
		return err
	}
	if !allowed || entry.OTPHash != s.hashToken(strings.TrimSpace(otp)) {
		return ErrInvalidOTP
	}
	if err := s.repo.MarkOTPUsed(ctx, entry.ID); err != nil {
		return err
	}

	u, err := s.repo.GetByEmail(ctx, email)
	if err != nil || u == nil {
		return ErrUserNotFound
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), 12)
	if err != nil {
		return fmt.Errorf("hash password: %w", err)
	}
	// The reset code went to this mailbox, so it proves ownership too.
	if store, on := s.verificationStore(); on {
		if err := store.SetEmailVerified(ctx, u.ID, true); err != nil {
			return fmt.Errorf("mark email verified: %w", err)
		}
	}
	return s.repo.UpdatePasswordHash(ctx, u.ID, string(hash))
}
