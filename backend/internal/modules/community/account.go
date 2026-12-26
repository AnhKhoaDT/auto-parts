package community

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EraseAccount anonymizes the author name on posts and comments.
func EraseAccount(ctx context.Context, pool *pgxpool.Pool, userID uuid.UUID) error {
	for _, query := range []string{
		`UPDATE post_comments SET author_name = 'Tài khoản đã xóa' WHERE user_id = $1`,
		`UPDATE community_posts SET author_name = 'Tài khoản đã xóa' WHERE author_user_id = $1 AND seller_id IS NULL`,
	} {
		if _, err := pool.Exec(ctx, query, userID); err != nil {
			return fmt.Errorf("erase community data: %w", err)
		}
	}
	return nil
}
