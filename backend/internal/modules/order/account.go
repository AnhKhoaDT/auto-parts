package order

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

const unfinished = `status NOT IN ('HOAN_THANH', 'DA_HUY')`

// HasOpenOrders reports whether the buyer still has an order in progress.
func HasOpenOrders(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) (bool, error) {
	return exists(ctx, pool, `SELECT EXISTS (SELECT 1 FROM orders WHERE user_id = $1 AND `+unfinished+`)`, userID)
}

// HasOpenShopOrders reports whether the shop still has an order to fulfil.
func HasOpenShopOrders(ctx context.Context, pool *pgxpool.Pool, sellerID uuid.UUID) (bool, error) {
	return exists(ctx, pool, `SELECT EXISTS (SELECT 1 FROM orders WHERE seller_id = $1 AND `+unfinished+`)`, sellerID)
}

func exists(ctx context.Context, pool *pgxpool.Pool, query string, id uuid.UUID) (bool, error) {
	var found bool
	if err := pool.QueryRow(ctx, query, id).Scan(&found); err != nil {
		return false, fmt.Errorf("check open orders: %w", err)
	}
	return found, nil
}
