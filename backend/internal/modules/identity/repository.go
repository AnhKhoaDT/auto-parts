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
	ErrUserNotFound    = errors.New("user not found")
	ErrTokenNotFound   = errors.New("refresh token not found")
	ErrDuplicateEmail  = errors.New("email already registered")
)

// Repository defines data access contract for identity domain.
type Repository interface {
	CreateUser(ctx context.Context, u *User) error
	GetByEmail(ctx context.Context, email string) (*User, error)
	GetByID(ctx context.Context, id uuid.UUID) (*User, error)
	CreateRefreshToken(ctx context.Context, t *RefreshToken) error
	GetRefreshToken(ctx context.Context, tokenHash string) (*RefreshToken, error)
	RevokeRefreshToken(ctx context.Context, id uuid.UUID) error
	ListUsers(ctx context.Context, role, status, search string, page, limit int) (*PaginatedUsers, error)
	AdminUpdateUser(ctx context.Context, id uuid.UUID, in AdminUpdateUserInput) (*User, error)
	UpdatePasswordHash(ctx context.Context, id uuid.UUID, hash string) error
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
		INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
		VALUES ($1, $2, $3, $4, $5)
	`
	if t.ID == uuid.Nil {
		t.ID = uuid.New()
	}
	t.CreatedAt = time.Now().UTC()

	_, err := r.pool.Exec(ctx, query, t.ID, t.UserID, t.TokenHash, t.ExpiresAt, t.CreatedAt)
	if err != nil {
		return fmt.Errorf("create refresh token: %w", err)
	}
	return nil
}

// GetRefreshToken fetches unrevoked token record by matching hash.
func (r *pgRepo) GetRefreshToken(ctx context.Context, tokenHash string) (*RefreshToken, error) {
	query := `
		SELECT id, user_id, token_hash, expires_at, revoked_at, created_at
		FROM refresh_tokens
		WHERE token_hash = $1
	`
	var t RefreshToken
	err := r.pool.QueryRow(ctx, query, tokenHash).Scan(
		&t.ID, &t.UserID, &t.TokenHash, &t.ExpiresAt, &t.RevokedAt, &t.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrTokenNotFound
		}
		return nil, fmt.Errorf("get refresh token: %w", err)
	}
	return &t, nil
}

// RevokeRefreshToken invalidates an active session token.
func (r *pgRepo) RevokeRefreshToken(ctx context.Context, id uuid.UUID) error {
	now := time.Now().UTC()
	query := `UPDATE refresh_tokens SET revoked_at = $1 WHERE id = $2`
	_, err := r.pool.Exec(ctx, query, now, id)
	if err != nil {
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
			SELECT id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at
			FROM users
			WHERE ($1 = '' OR role = $1)
			  AND ($2 = '' OR ($2 = 'ACTIVE' AND is_active = TRUE) OR ($2 = 'LOCKED' AND is_active = FALSE))
			  AND ($3 = '' OR email ILIKE '%' || $3 || '%' OR full_name ILIKE '%' || $3 || '%' OR COALESCE(phone, '') ILIKE '%' || $3 || '%')
			ORDER BY created_at DESC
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
			if err := rows.Scan(&u.ID, &u.Email, &u.PasswordHash, &u.FullName, &u.Phone, &u.Role, &u.IsActive, &u.CreatedAt, &u.UpdatedAt); err != nil {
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
	query := `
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

// UpdatePasswordHash replaces a user's bcrypt password hash.
func (r *pgRepo) UpdatePasswordHash(ctx context.Context, id uuid.UUID, hash string) error {
	tag, err := r.pool.Exec(ctx, `UPDATE users SET password_hash = $2, updated_at = $3 WHERE id = $1`, id, hash, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("update password hash: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}

