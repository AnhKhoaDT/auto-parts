package identity

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// CreatePhoneCode stores a code if allow accepts the recent sends; locks stop parallel requests.
func (r *pgRepo) CreatePhoneCode(ctx context.Context, c PhoneCode, allow func(SendStats) error) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin phone code: %w", err)
	}
	defer tx.Rollback(ctx)
	for _, key := range []string{c.UserID.String(), c.PhoneHash} {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, key); err != nil {
			return fmt.Errorf("lock phone code: %w", err)
		}
	}
	var st SendStats
	var last *time.Time
	if err := tx.QueryRow(ctx, `
		SELECT COUNT(*) FILTER (WHERE user_id = $1), COUNT(*) FILTER (WHERE phone_hash = $2), MAX(created_at)
		FROM phone_verification_codes
		WHERE (user_id = $1 OR phone_hash = $2) AND created_at > $3`,
		c.UserID, c.PhoneHash, c.CreatedAt.Add(-24*time.Hour)).Scan(&st.UserCount, &st.PhoneCount, &last); err != nil {
		return fmt.Errorf("count phone codes: %w", err)
	}
	if last != nil {
		st.LastSent = *last
	}
	if err := allow(st); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO phone_verification_codes (user_id, phone_hash, code_hash, created_at, expires_at)
		VALUES ($1, $2, $3, $4, $5)`, c.UserID, c.PhoneHash, c.CodeHash, c.CreatedAt, c.ExpiresAt); err != nil {
		return fmt.Errorf("save phone code: %w", err)
	}
	return tx.Commit(ctx)
}

// UsePhoneCode counts the attempt atomically and consumes the newest code when it matches.
func (r *pgRepo) UsePhoneCode(ctx context.Context, userID uuid.UUID, phoneHash, codeHash string, maxAttempts int) (bool, error) {
	var id uuid.UUID
	var matches bool
	err := r.pool.QueryRow(ctx, `
		UPDATE phone_verification_codes SET attempts = attempts + 1
		WHERE id = (SELECT id FROM phone_verification_codes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1)
		  AND phone_hash = $2 AND used_at IS NULL AND expires_at > NOW() AND attempts < $4
		RETURNING id, code_hash = $3`, userID, phoneHash, codeHash, maxAttempts).Scan(&id, &matches)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("check phone code: %w", err)
	}
	if !matches {
		return false, nil
	}
	tag, err := r.pool.Exec(ctx, `UPDATE phone_verification_codes SET used_at = NOW() WHERE id = $1 AND used_at IS NULL`, id)
	if err != nil {
		return false, fmt.Errorf("consume phone code: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

// SetPhoneVerified records the verified number as the account's phone.
func (r *pgRepo) SetPhoneVerified(ctx context.Context, userID uuid.UUID, phone string) error {
	if _, err := r.pool.Exec(ctx, `
		UPDATE users SET phone = $2, phone_verified_number = $2, phone_verified_at = NOW(), updated_at = NOW()
		WHERE id = $1`, userID, phone); err != nil {
		return fmt.Errorf("save verified phone: %w", err)
	}
	return nil
}

// SetActivated is the administrator's manual switch; revoking also forgets the verified number.
func (r *pgRepo) SetActivated(ctx context.Context, userID uuid.UUID, activated bool) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE users SET phone_verified_at = CASE WHEN $2 THEN NOW() END,
			phone_verified_number = CASE WHEN $2 THEN phone_verified_number END, updated_at = NOW()
		WHERE id = $1`, userID, activated)
	if err != nil {
		return fmt.Errorf("set activation: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrUserNotFound
	}
	return nil
}
