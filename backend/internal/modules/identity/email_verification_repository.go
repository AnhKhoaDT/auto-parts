package identity

import (
	"context"

	"github.com/google/uuid"
)

// EmailVerified reports whether the owner has proved control of the address.
func (r *pgRepo) EmailVerified(ctx context.Context, userID uuid.UUID) (bool, error) {
	var verified bool
	err := r.pool.QueryRow(ctx, `SELECT email_verified_at IS NOT NULL FROM users WHERE id = $1`, userID).Scan(&verified)
	return verified, err
}

// SetEmailVerified stamps or clears the proof.
func (r *pgRepo) SetEmailVerified(ctx context.Context, userID uuid.UUID, verified bool) error {
	_, err := r.pool.Exec(ctx, `UPDATE users SET email_verified_at = CASE WHEN $2 THEN now() END WHERE id = $1`, userID, verified)
	return err
}
