package quote

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EraseAccount strips contact details from quote requests.
func EraseAccount(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) error {
	for _, query := range []string{
		`UPDATE quote_requests SET garage_name = 'Tài khoản đã xóa', phone = '' WHERE user_id = $1`,
	} {
		if _, err := pool.Exec(ctx, query, userID); err != nil {
			return fmt.Errorf("erase quote data: %w", err)
		}
	}
	return nil
}
