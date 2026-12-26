package identity

import (
	"context"
	"errors"
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrUserNotFound   = errors.New("user not found")
	ErrTokenNotFound  = errors.New("refresh token not found")
	ErrDuplicateEmail = errors.New("email already registered")
)

// Repository defines data access contract for identity domain.
type Repository interface {
	CreateUser(ctx context.Context, u *User) error
	GetByEmail(ctx context.Context, email string) (*User, error)
	GetByID(ctx context.Context, id uuid.UUID) (*User, error)
	CreateRefreshToken(ctx context.Context, t *RefreshToken) error
	ConsumeRefreshToken(ctx context.Context, tokenHash, audience string) (uuid.UUID, error)
	RevokeRefreshTokenByHash(ctx context.Context, tokenHash string) (uuid.UUID, error)
	RevokeAllRefreshTokens(ctx context.Context, userID uuid.UUID) error
	UpdateOwnProfile(ctx context.Context, userID uuid.UUID, fullName string, phone *string) error
	AnonymizeUser(ctx context.Context, userID uuid.UUID, email, name string) error
	RecordConsent(ctx context.Context, userID uuid.UUID, version string) error
	ListUsers(ctx context.Context, role, status, activation, search string, page, limit int) (*PaginatedUsers, error)
	SetActivated(ctx context.Context, userID uuid.UUID, activated bool) error
	AdminUpdateUser(ctx context.Context, id uuid.UUID, in AdminUpdateUserInput) (*User, error)
	UpdatePasswordHash(ctx context.Context, id uuid.UUID, hash string) error
	CreateResetOTP(ctx context.Context, o *PasswordResetOTP) error
	UpdateResetOTPDelivery(ctx context.Context, id uuid.UUID, deliveryStatus string, deliveryErr *string) error
	GetLatestPendingOTP(ctx context.Context, email string) (*PasswordResetOTP, error)
	ClaimOTPAttempt(ctx context.Context, id uuid.UUID) (bool, error)
	MarkOTPUsed(ctx context.Context, id uuid.UUID) error
	CreatePhoneCode(ctx context.Context, c PhoneCode, allow func(SendStats) error) error
	UsePhoneCode(ctx context.Context, userID uuid.UUID, phoneHash, codeHash string, maxAttempts int) (bool, error)
	SetPhoneVerified(ctx context.Context, userID uuid.UUID, phone string) error
	ExpirePendingOTPs(ctx context.Context, email string) error
	ListResetOTPs(ctx context.Context, status, search, dateFrom, dateTo string, page, limit int) (*PaginatedOTPs, error)
}

type pgRepo struct {
	pool *pgxpool.Pool
}

// NewRepository creates a PostgreSQL backed repository instance.
func NewRepository(pool *pgxpool.Pool) Repository {
	return &pgRepo{pool: pool}
}

// CreateUser persists a new user record using parameterized SQL.
func (r *pgRepo) CreateUser(ctx context.Context, u *User) error {
	query := `
		INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at, terms_version, terms_accepted_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULLIF($10::text, ''), CASE WHEN $10::text = '' THEN NULL ELSE $8::timestamptz END)
	`
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	now := time.Now().UTC()
	u.CreatedAt = now
	u.UpdatedAt = now

	_, err := r.pool.Exec(ctx, query,
		u.ID, u.Email, u.PasswordHash, u.FullName, u.Phone, u.Role, u.IsActive, u.CreatedAt, u.UpdatedAt, u.TermsVersion,
	)
	if err != nil {
		return fmt.Errorf("create user: %w", err)
	}
	return nil
}

// GetByEmail retrieves an active user matching the email address.
func (r *pgRepo) GetByEmail(ctx context.Context, email string) (*User, error) {
	query := `
		SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at, phone_verified_at IS NOT NULL
		FROM users
		WHERE email = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt, &u.Activated,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("get user by email: %w", err)
	}
	return &u, nil
}

// GetByID finds a single user record by its primary key.
func (r *pgRepo) GetByID(ctx context.Context, id uuid.UUID) (*User, error) {
	query := `
		SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at, phone_verified_at IS NOT NULL
		FROM users
		WHERE id = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt, &u.Activated,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("get user by id: %w", err)
	}
	return &u, nil
}

// CreateRefreshToken records a session token hash into database.
func (r *pgRepo) CreateRefreshToken(ctx context.Context, t *RefreshToken) error {
	query := `
		INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at, audience)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	if t.ID == uuid.Nil {
		t.ID = uuid.New()
	}
	t.CreatedAt = time.Now().UTC()

	_, err := r.pool.Exec(ctx, query, t.ID, t.UserID, t.TokenHash, t.ExpiresAt, t.CreatedAt, t.Audience)
	if err != nil {
		return fmt.Errorf("create refresh token: %w", err)
	}
	return nil
}

// ConsumeRefreshToken revokes a live token of this portal in one statement, so it rotates only once.
func (r *pgRepo) ConsumeRefreshToken(ctx context.Context, tokenHash, audience string) (uuid.UUID, error) {
	query := `
		UPDATE refresh_tokens SET revoked_at = $1
		WHERE token_hash = $2 AND audience = $3 AND revoked_at IS NULL AND expires_at > $1
		RETURNING user_id
	`
	var userID uuid.UUID
	if err := r.pool.QueryRow(ctx, query, time.Now().UTC(), tokenHash, audience).Scan(&userID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, ErrTokenNotFound
		}
		return uuid.Nil, fmt.Errorf("consume refresh token: %w", err)
	}
	return userID, nil
}

// RevokeRefreshTokenByHash ends one session and reports whose it was; nil when it was already ended.
func (r *pgRepo) RevokeRefreshTokenByHash(ctx context.Context, tokenHash string) (uuid.UUID, error) {
	var userID uuid.UUID
	err := r.pool.QueryRow(ctx,
		`UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING user_id`,
		tokenHash).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("revoke refresh token: %w", err)
	}
	return userID, nil
}

// ListUsers returns paginated user accounts filtered by role, active status, and keyword.
func (r *pgRepo) ListUsers(ctx context.Context, role, status, activation, search string, page, limit int) (*PaginatedUsers, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := (page - 1) * limit

	var (
		total             int
		items             = make([]User, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM users
			WHERE ($1 = '' OR role = $1)
			  AND ($2 = '' OR ($2 = 'ACTIVE' AND is_active = TRUE) OR ($2 = 'LOCKED' AND is_active = FALSE))
			  AND ($3 = '' OR email ILIKE '%' || $3 || '%' OR full_name ILIKE '%' || $3 || '%' OR COALESCE(phone, '') ILIKE '%' || $3 || '%')
			  AND ($4 = '' OR (phone_verified_at IS NOT NULL) = ($4 = 'ACTIVATED'))
		`
		if err := r.pool.QueryRow(ctx, countQuery, role, status, search, activation).Scan(&total); err != nil {
			countErr = fmt.Errorf("count users: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT u.id, u.email, u.password_hash, u.full_name, u.phone, u.role, u.is_active,
			       g.code, g.status, u.created_at, u.updated_at, u.phone_verified_at IS NOT NULL
			FROM users u
			LEFT JOIN LATERAL (
				SELECT code, status FROM b2b_garages WHERE user_id = u.id LIMIT 1
			) g ON TRUE
			WHERE ($1 = '' OR u.role = $1)
			  AND ($2 = '' OR ($2 = 'ACTIVE' AND u.is_active = TRUE) OR ($2 = 'LOCKED' AND u.is_active = FALSE))
			  AND ($3 = '' OR u.email ILIKE '%' || $3 || '%' OR u.full_name ILIKE '%' || $3 || '%' OR COALESCE(u.phone, '') ILIKE '%' || $3 || '%')
			  AND ($4 = '' OR (u.phone_verified_at IS NOT NULL) = ($4 = 'ACTIVATED'))
			ORDER BY u.created_at DESC
			LIMIT $5 OFFSET $6
		`
		rows, err := r.pool.Query(ctx, dataQuery, role, status, search, activation, limit, offset)
		if err != nil {
			listErr = fmt.Errorf("list users: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var u User
			if err := rows.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.PartnerCode, &u.PartnerStatus, &u.CreatedAt, &u.UpdatedAt, &u.Activated); err != nil {
				listErr = fmt.Errorf("scan user: %w", err)
				return
			}
			items = append(items, u)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages < 1 {
		totalPages = 1
	}
	return &PaginatedUsers{
		Items:      items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// AdminUpdateUser updates profile fields, role, or active lock status for a user.
func (r *pgRepo) AdminUpdateUser(ctx context.Context, id uuid.UUID, in AdminUpdateUserInput) (*User, error) {
	var roleStr *string
	if in.Role != nil {
		s := string(*in.Role)
		roleStr = &s
	}
	// Locking an account also revokes its sessions.
	query := `
		WITH revoked AS (
			UPDATE refresh_tokens SET revoked_at = $6
			WHERE user_id = $1 AND revoked_at IS NULL AND $5::boolean IS FALSE
		)
		UPDATE users
		SET full_name  = COALESCE($2, full_name),
		    phone      = COALESCE($3, phone),
		    role       = COALESCE($4, role),
		    is_active  = COALESCE($5, is_active),
		    updated_at = $6
		WHERE id = $1
		RETURNING id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at, phone_verified_at IS NOT NULL
	`
	var u User
	err := r.pool.QueryRow(ctx, query, id, in.FullName, in.Phone, roleStr, in.IsActive, time.Now().UTC()).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt, &u.Activated,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrUserNotFound
		}
		return nil, fmt.Errorf("admin update user: %w", err)
	}
	return &u, nil
}

// UpdatePasswordHash replaces the bcrypt hash and revokes every session of the user.
func (r *pgRepo) UpdatePasswordHash(ctx context.Context, id uuid.UUID, hash string) error {
	query := `
		WITH revoked AS (
			UPDATE refresh_tokens SET revoked_at = $3 WHERE user_id = $1 AND revoked_at IS NULL
		)
		UPDATE users SET password_hash = $2, updated_at = $3 WHERE id = $1
	`
	tag, err := r.pool.Exec(ctx, query, id, hash, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("update password hash: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

// CreateResetOTP persists a new password reset OTP record.
func (r *pgRepo) CreateResetOTP(ctx context.Context, o *PasswordResetOTP) error {
	if o.ID == uuid.Nil {
		o.ID = uuid.New()
	}
	if o.CreatedAt.IsZero() {
		o.CreatedAt = time.Now().UTC()
	}
	query := `
		INSERT INTO password_reset_otps (id, user_id, email, otp_hash, status, delivery_status, delivery_error, attempts, issued_by, expires_at, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`
	_, err := r.pool.Exec(ctx, query,
		o.ID, o.UserID, o.Email, o.OTPHash, o.Status, o.DeliveryStatus, o.DeliveryError, o.Attempts, o.IssuedBy, o.ExpiresAt, o.CreatedAt,
	)
	if err != nil {
		return fmt.Errorf("create reset otp: %w", err)
	}
	return nil
}

// UpdateResetOTPDelivery updates email delivery status and optional error detail.
func (r *pgRepo) UpdateResetOTPDelivery(ctx context.Context, id uuid.UUID, deliveryStatus string, deliveryErr *string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE password_reset_otps SET delivery_status = $2, delivery_error = $3 WHERE id = $1`,
		id, deliveryStatus, deliveryErr,
	)
	if err != nil {
		return fmt.Errorf("update otp delivery: %w", err)
	}
	return nil
}

// ExpirePendingOTPs invalidates older unused OTPs when a newer code is issued.
func (r *pgRepo) ExpirePendingOTPs(ctx context.Context, email string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE password_reset_otps SET status = 'EXPIRED' WHERE email = $1 AND status = 'PENDING'`,
		email,
	)
	if err != nil {
		return fmt.Errorf("expire pending otps: %w", err)
	}
	return nil
}

// GetLatestPendingOTP fetches the newest active OTP for verification.
func (r *pgRepo) GetLatestPendingOTP(ctx context.Context, email string) (*PasswordResetOTP, error) {
	query := `
		SELECT id, user_id, email, otp_hash, status, delivery_status, delivery_error, attempts, issued_by, expires_at, used_at, created_at
		FROM password_reset_otps
		WHERE email = $1 AND status = 'PENDING'
		ORDER BY created_at DESC
		LIMIT 1
	`
	var o PasswordResetOTP
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&o.ID, &o.UserID, &o.Email, &o.OTPHash, &o.Status, &o.DeliveryStatus, &o.DeliveryError, &o.Attempts, &o.IssuedBy, &o.ExpiresAt, &o.UsedAt, &o.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("get latest pending otp: %w", err)
	}
	return &o, nil
}

// ClaimOTPAttempt spends one of the five tries atomically, so parallel guesses cannot exceed it.
func (r *pgRepo) ClaimOTPAttempt(ctx context.Context, id uuid.UUID) (bool, error) {
	tag, err := r.pool.Exec(ctx, `UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = $1 AND status = 'PENDING' AND attempts < 5`, id)
	if err != nil {
		return false, fmt.Errorf("claim otp attempt: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

// MarkOTPUsed consumes a pending OTP; a code already used is rejected.
func (r *pgRepo) MarkOTPUsed(ctx context.Context, id uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `UPDATE password_reset_otps SET status = 'USED', used_at = $2 WHERE id = $1 AND status = 'PENDING'`, id, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("mark otp used: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrInvalidOTP
	}
	return nil
}

// ListResetOTPs returns paginated password reset OTP logs with filters.
func (r *pgRepo) ListResetOTPs(ctx context.Context, status, search, dateFrom, dateTo string, page, limit int) (*PaginatedOTPs, error) {
	if page <= 0 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := (page - 1) * limit

	where := `WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	effectiveStatus := `CASE WHEN status = 'PENDING' AND expires_at < NOW() THEN 'EXPIRED' ELSE status END`
	if status != "" {
		where += fmt.Sprintf(` AND (%s) = $%d`, effectiveStatus, argIdx)
		args = append(args, status)
		argIdx++
	}
	if search != "" {
		where += fmt.Sprintf(` AND email ILIKE $%d`, argIdx)
		args = append(args, "%"+search+"%")
		argIdx++
	}
	if dateFrom != "" {
		where += fmt.Sprintf(` AND created_at >= $%d::date`, argIdx)
		args = append(args, dateFrom)
		argIdx++
	}
	if dateTo != "" {
		where += fmt.Sprintf(` AND created_at < ($%d::date + INTERVAL '1 day')`, argIdx)
		args = append(args, dateTo)
		argIdx++
	}

	var total int
	items := []PasswordResetOTP{}
	var wg sync.WaitGroup
	var countErr, listErr error

	wg.Add(2)
	go func() {
		defer wg.Done()
		countErr = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM password_reset_otps `+where, args...).Scan(&total)
	}()
	go func() {
		defer wg.Done()
		q := fmt.Sprintf(`
			SELECT id, user_id, email, otp_hash, %s AS effective_status, delivery_status, delivery_error, attempts, issued_by, expires_at, used_at, created_at
			FROM password_reset_otps %s
			ORDER BY created_at DESC
			LIMIT $%d OFFSET $%d
		`, effectiveStatus, where, argIdx, argIdx+1)
		listArgs := append(append([]interface{}{}, args...), limit, offset)
		rows, err := r.pool.Query(ctx, q, listArgs...)
		if err != nil {
			listErr = err
			return
		}
		defer rows.Close()
		for rows.Next() {
			var o PasswordResetOTP
			if err := rows.Scan(
				&o.ID, &o.UserID, &o.Email, &o.OTPHash, &o.Status, &o.DeliveryStatus, &o.DeliveryError, &o.Attempts, &o.IssuedBy, &o.ExpiresAt, &o.UsedAt, &o.CreatedAt,
			); err != nil {
				listErr = err
				return
			}
			items = append(items, o)
		}
		listErr = rows.Err()
	}()
	wg.Wait()

	if countErr != nil {
		return nil, fmt.Errorf("count otps: %w", countErr)
	}
	if listErr != nil {
		return nil, fmt.Errorf("list otps: %w", listErr)
	}
	if items == nil {
		items = []PasswordResetOTP{}
	}
	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages == 0 {
		totalPages = 1
	}
	return &PaginatedOTPs{
		Items:      items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// RevokeAllRefreshTokens signs the account out of every device and portal.
func (r *pgRepo) RevokeAllRefreshTokens(ctx context.Context, userID uuid.UUID) error {
	if _, err := r.pool.Exec(ctx, `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, userID); err != nil {
		return fmt.Errorf("revoke sessions: %w", err)
	}
	return nil
}

// UpdateOwnProfile saves the fields an account may change about itself.
func (r *pgRepo) UpdateOwnProfile(ctx context.Context, userID uuid.UUID, fullName string, phone *string) error {
	if _, err := r.pool.Exec(ctx, `UPDATE users SET full_name = $2, phone = $3, updated_at = NOW() WHERE id = $1`, userID, fullName, phone); err != nil {
		return fmt.Errorf("update profile: %w", err)
	}
	return nil
}

// AnonymizeUser strips personal data and disables login; the row stays for order records.
func (r *pgRepo) AnonymizeUser(ctx context.Context, userID uuid.UUID, email, name string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin anonymize: %w", err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `DELETE FROM password_reset_otps WHERE user_id = $1 OR email = (SELECT email FROM users WHERE id = $1)`, userID); err != nil {
		return fmt.Errorf("delete reset codes: %w", err)
	}
	if _, err := tx.Exec(ctx, `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, userID); err != nil {
		return fmt.Errorf("revoke sessions: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE users SET email = $2, full_name = $3, phone = NULL, phone_verified_number = NULL, phone_verified_at = NULL, password_hash = '!', is_active = FALSE,
			deleted_at = NOW(), updated_at = NOW()
		WHERE id = $1`, userID, email, name); err != nil {
		return fmt.Errorf("anonymize user: %w", err)
	}
	return tx.Commit(ctx)
}

// RecordConsent stores when the account accepted which policy version.
func (r *pgRepo) RecordConsent(ctx context.Context, userID uuid.UUID, version string) error {
	if _, err := r.pool.Exec(ctx, `UPDATE users SET terms_accepted_at = NOW(), terms_version = $2 WHERE id = $1`, userID, version); err != nil {
		return fmt.Errorf("record consent: %w", err)
	}
	return nil
}
