package catalog

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EraseAccount removes the saved cars and service book.
func EraseAccount(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) error {
	for _, query := range []string{
		`DELETE FROM vehicle_service_logs WHERE user_id = $1`,
		`DELETE FROM user_vehicles WHERE user_id = $1`,
	} {
		if _, err := pool.Exec(ctx, query, userID); err != nil {
			return fmt.Errorf("erase catalog data: %w", err)
		}
	}
	return nil
}
