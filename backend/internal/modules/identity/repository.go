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
	RevokeRefreshTokenByHash(ctx context.Context, tokenHash string) error
	ListUsers(ctx context.Context, role, status, search string, page, limit int) (*PaginatedUsers, error)
	AdminUpdateUser(ctx context.Context, id uuid.UUID, in AdminUpdateUserInput) (*User, error)
	UpdatePasswordHash(ctx context.Context, id uuid.UUID, hash string) error
	CreateResetOTP(ctx context.Context, o *PasswordResetOTP) error
	UpdateResetOTPDelivery(ctx context.Context, id uuid.UUID, deliveryStatus string, deliveryErr *string) error
	GetLatestPendingOTP(ctx context.Context, email string) (*PasswordResetOTP, error)
	IncrementOTPAttempts(ctx context.Context, id uuid.UUID) error
	MarkOTPUsed(ctx context.Context, id uuid.UUID) error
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
		INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	now := time.Now().UTC()
	u.CreatedAt = now
	u.UpdatedAt = now

	_, err := r.pool.Exec(ctx, query,
		u.ID, u.Email, u.PasswordHash, u.FullName, u.Phone, u.Role, u.IsActive, u.CreatedAt, u.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("create user: %w", err)
	}
	return nil
}

// GetByEmail retrieves an active user matching the email address.
func (r *pgRepo) GetByEmail(ctx context.Context, email string) (*User, error) {
	query := `
		SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at
		FROM users
		WHERE email = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt,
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
		SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at
		FROM users
		WHERE id = $1
	`
	var u User
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt,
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

// RevokeRefreshTokenByHash ends the session holding this token, if it is still live.
func (r *pgRepo) RevokeRefreshTokenByHash(ctx context.Context, tokenHash string) error {
	query := `UPDATE refresh_tokens SET revoked_at = $1 WHERE token_hash = $2 AND revoked_at IS NULL`
	if _, err := r.pool.Exec(ctx, query, time.Now().UTC(), tokenHash); err != nil {
		return fmt.Errorf("revoke refresh token: %w", err)
	}
	return nil
}

// ListUsers returns paginated user accounts filtered by role, active status, and keyword.
func (r *pgRepo) ListUsers(ctx context.Context, role, status, search string, page, limit int) (*PaginatedUsers, error) {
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
		`
		if err := r.pool.QueryRow(ctx, countQuery, role, status, search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count users: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT u.id, u.email, u.password_hash, u.full_name, u.phone, u.role, u.is_active,
			       g.code, g.status, u.created_at, u.updated_at
			FROM users u
			LEFT JOIN LATERAL (
				SELECT code, status FROM b2b_garages WHERE user_id = u.id LIMIT 1
			) g ON TRUE
			WHERE ($1 = '' OR u.role = $1)
			  AND ($2 = '' OR ($2 = 'ACTIVE' AND u.is_active = TRUE) OR ($2 = 'LOCKED' AND u.is_active = FALSE))
			  AND ($3 = '' OR u.email ILIKE '%' || $3 || '%' OR u.full_name ILIKE '%' || $3 || '%' OR COALESCE(u.phone, '') ILIKE '%' || $3 || '%')
			ORDER BY u.created_at DESC
			LIMIT $4 OFFSET $5
		`
		rows, err := r.pool.Query(ctx, dataQuery, role, status, search, limit, offset)
		if err != nil {
			listErr = fmt.Errorf("list users: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var u User
			if err := rows.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.PartnerCode, &u.PartnerStatus, &u.CreatedAt, &u.UpdatedAt); err != nil {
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
		RETURNING id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at
	`
	var u User
	err := r.pool.QueryRow(ctx, query, id, in.FullName, in.Phone, roleStr, in.IsActive, time.Now().UTC()).Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt,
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

// IncrementOTPAttempts tracks failed OTP verification tries.
func (r *pgRepo) IncrementOTPAttempts(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = $1`, id)
	return err
}

// MarkOTPUsed marks an OTP as consumed after password reset succeeds.
func (r *pgRepo) MarkOTPUsed(ctx context.Context, id uuid.UUID) error {
	now := time.Now().UTC()
	_, err := r.pool.Exec(ctx, `UPDATE password_reset_otps SET status = 'USED', used_at = $2 WHERE id = $1`, id, now)
	return err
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
