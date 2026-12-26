package notify

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EraseAccount removes the notification inbox.
func EraseAccount(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) error {
	for _, query := range []string{
		`DELETE FROM user_notifications WHERE user_id = $1`,
	} {
		if _, err := pool.Exec(ctx, query, userID); err != nil {
			return fmt.Errorf("erase notify data: %w", err)
		}
	}
	return nil
}
