package b2b

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// HasDebt reports whether the account's garage still owes money.
func HasDebt(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) (bool, error) {
	var owes bool
	err := pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM b2b_garages WHERE user_id = $1 AND current_debt > 0)`, userID).Scan(&owes)
	if err != nil {
		return false, fmt.Errorf("check garage debt: %w", err)
	}
	return owes, nil
}
