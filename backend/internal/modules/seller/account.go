package seller

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ShopOf returns the account's shop, or uuid.Nil when it has none.
func ShopOf(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) (uuid.UUID, error) {
	var id uuid.UUID
	err := pool.QueryRow(ctx, `SELECT id FROM sellers WHERE user_id = $1`, userID).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("find shop: %w", err)
	}
	return id, nil
}

// CloseShopOf stops a deleted owner's shop from selling; its business records stay.
func CloseShopOf(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) error {
	if _, err := pool.Exec(ctx, `UPDATE sellers SET approval_status = $2, updated_at = NOW() WHERE user_id = $1`, userID, StatusSuspended); err != nil {
		return fmt.Errorf("close shop: %w", err)
	}
	return nil
}
