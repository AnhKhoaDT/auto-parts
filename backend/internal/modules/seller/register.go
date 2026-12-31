package seller

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"strings"
	"unicode/utf8"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/slug"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"golang.org/x/crypto/bcrypt"
)

var (
	ErrEmailExists     = errors.New("email is already registered")
	ErrConsentRequired = errors.New("the terms and privacy policy must be accepted")
)

// RegisterSellerInput creates both a user account and a PENDING seller shop in one step.
type RegisterSellerInput struct {
	FullName          string `json:"full_name"`
	Email             string `json:"email"`
	Password          string `json:"password"`
	Phone             string `json:"phone"`
	ShopName          string `json:"shop_name"`
	Address           string `json:"address"`
	Province          string `json:"province"`
	Description       string `json:"description"`
	BankCode          string `json:"bank_code"`
	BankName          string `json:"bank_name"`
	BankAccountNumber string `json:"bank_account_number"`
	BankAccountName   string `json:"bank_account_name"`
	SupportsCOD       *bool  `json:"supports_cod"`
	AcceptTerms       bool   `json:"accept_terms"`
	// Verification is the identity and tax data an admin reviews with the application.
	Verification Verification `json:"verification"`
}

func (in RegisterSellerInput) shop() ApplySellerInput {
	return ApplySellerInput{
		ShopName:          in.ShopName,
		Phone:             in.Phone,
		Address:           in.Address,
		Province:          in.Province,
		Description:       in.Description,
		BankCode:          in.BankCode,
		BankName:          in.BankName,
		BankAccountNumber: in.BankAccountNumber,
		BankAccountName:   in.BankAccountName,
		SupportsCOD:       in.SupportsCOD,
		Legal:             &in.Verification,
	}
}

func validateRegisterInput(in *RegisterSellerInput) error {
	in.FullName = strings.TrimSpace(in.FullName)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if utf8.RuneCountInString(in.FullName) < 2 || utf8.RuneCountInString(in.FullName) > 100 {
		return fmt.Errorf("%w: full_name must be 2-100 characters", ErrInvalidInput)
	}
	if addr, err := mail.ParseAddress(in.Email); err != nil || addr.Address != in.Email {
		return fmt.Errorf("%w: invalid email address", ErrInvalidInput)
	}
	if len(in.Password) < 8 || len(in.Password) > 72 {
		return fmt.Errorf("%w: password must be 8-72 characters", ErrInvalidInput)
	}
	if !in.AcceptTerms {
		return ErrConsentRequired
	}
	if err := in.Verification.validate(); err != nil {
		return err
	}
	applyIn := in.shop()
	if err := validateApplyInput(&applyIn); err != nil {
		return err
	}
	in.ShopName = applyIn.ShopName
	in.Phone = applyIn.Phone
	in.Address = applyIn.Address
	in.Province = applyIn.Province
	in.Description = applyIn.Description
	in.BankCode = applyIn.BankCode
	in.BankName = applyIn.BankName
	in.BankAccountNumber = applyIn.BankAccountNumber
	in.BankAccountName = applyIn.BankAccountName
	return nil
}

// RegisterWithAccount atomically creates a user (CUSTOMER until approved) and a PENDING seller shop.
func (r *Repository) RegisterWithAccount(ctx context.Context, in RegisterSellerInput, passwordHash string) (*Seller, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin seller register tx: %w", err)
	}
	defer tx.Rollback(ctx)

	userID := uuid.New()
	_, err = tx.Exec(ctx, `
		INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active)
		VALUES ($1, $2, $3, $4, $5, 'CUSTOMER', TRUE)
	`, userID, in.Email, passwordHash, in.FullName, in.Phone)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrEmailExists
		}
		return nil, fmt.Errorf("insert seller user: %w", err)
	}

	sellerID := uuid.New()
	code := "SH-" + strings.ToUpper(sellerID.String()[:8])
	shopSlug := slug.Make(in.ShopName) + "-" + strings.ToLower(sellerID.String()[:6])
	supportsCOD := true
	if in.SupportsCOD != nil {
		supportsCOD = *in.SupportsCOD
	}

	legalType, legalName, idNumber, taxNo, legalAddress, verification := in.Verification.columns()

	var s Seller
	err = tx.QueryRow(ctx, `
		INSERT INTO sellers (
			id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			legal_type, legal_name, legal_id_number, legal_tax_code, legal_address, verification_status
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8,
			'', $9, $10, $11, $12,
			$13, $14, $15, FALSE,
			$16, $17, $18, $19, $20, $21
		)
		RETURNING id, user_id, code, shop_name, slug, phone, address, province,
			logo_url, description, bank_code, bank_name, bank_account_number,
			bank_account_name, supports_cod, approval_status, is_platform_owned,
			commission_rate, created_at, updated_at
	`, sellerID, userID, code, in.ShopName, shopSlug, in.Phone, in.Address, in.Province,
		in.Description, in.BankCode, in.BankName, in.BankAccountNumber,
		in.BankAccountName, supportsCOD, StatusPending,
		legalType, legalName, idNumber, taxNo, legalAddress, verification,
	).Scan(
		&s.ID, &s.UserID, &s.Code, &s.ShopName, &s.Slug, &s.Phone, &s.Address, &s.Province,
		&s.LogoURL, &s.Description, &s.BankCode, &s.BankName, &s.BankAccountNumber,
		&s.BankAccountName, &s.SupportsCOD, &s.ApprovalStatus, &s.IsPlatformOwned,
		&s.CommissionRate, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert seller profile: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit seller register tx: %w", err)
	}
	return &s, nil
}

// applyWithPassword opens a shop for an existing account once its password proves ownership.
func (s *Service) applyWithPassword(ctx context.Context, in RegisterSellerInput) (*Seller, error) {
	userID, hash, err := s.repo.ActiveCredentials(ctx, in.Email)
	if err != nil {
		return nil, err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil {
		return nil, ErrEmailExists
	}
	return s.repo.Apply(ctx, userID, in.shop())
}

// ActiveCredentials returns the password hash of an active account; locked ones stay "email taken".
func (r *Repository) ActiveCredentials(ctx context.Context, email string) (uuid.UUID, string, error) {
	var (
		id   uuid.UUID
		hash string
	)
	err := r.pool.QueryRow(ctx, `SELECT id, password_hash FROM users WHERE email = $1 AND is_active`, email).Scan(&id, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, "", ErrEmailExists
	}
	if err != nil {
		return uuid.Nil, "", fmt.Errorf("read credentials: %w", err)
	}
	return id, hash, nil
}

// Register creates both user account and PENDING seller profile in one transaction.
func (s *Service) Register(ctx context.Context, in RegisterSellerInput) (*Seller, error) {
	if err := validateRegisterInput(&in); err != nil {
		return nil, err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}
	created, err := s.repo.RegisterWithAccount(ctx, in, string(hash))
	if err == nil && s.newAccount != nil {
		if err := s.newAccount(ctx, in.Email); err != nil {
			return nil, fmt.Errorf("start email verification: %w", err)
		}
	}
	if errors.Is(err, ErrEmailExists) {
		created, err = s.applyWithPassword(ctx, in)
	}
	if err != nil {
		return nil, err
	}
	s.consent(ctx, created.UserID)
	if s.audit != nil && created.UserID != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     created.UserID,
			ActorEmail:  in.Email,
			ActorRole:   "CUSTOMER",
			Action:      "SELLER_REGISTER",
			EntityType:  "SELLER",
			EntityID:    created.ID.String(),
			Description: "New 1-step seller registration: " + created.ShopName,
			Metadata:    map[string]any{"shop_name": created.ShopName, "email": in.Email},
			Status:      "SUCCESS",
		})
	}
	if s.onEvent != nil {
		s.onEvent(ctx, "APPLIED", created)
	}
	return created, nil
}

// SetNewAccountHook runs only when sign-up created the account, not when it reused one.
func (s *Service) SetNewAccountHook(fn func(ctx context.Context, email string) error) {
	s.newAccount = fn
}

// SetConsentRecorder stores the accepted policy version on the owner's account.
func (s *Service) SetConsentRecorder(record func(ctx context.Context, userID uuid.UUID) error) {
	s.recordConsent = record
}

// The account already exists here, so a failed write is logged rather than failing the sign-up.
func (s *Service) consent(ctx context.Context, userID *uuid.UUID) {
	if s.recordConsent == nil || userID == nil {
		return
	}
	if err := s.recordConsent(ctx, *userID); err != nil {
		slog.Error("record seller consent", "user_id", *userID, "error", err)
	}
}
