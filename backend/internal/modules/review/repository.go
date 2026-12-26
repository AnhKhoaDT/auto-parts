package review

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository stores reviews. shortcut: it reads orders directly, move behind the order service if that schema starts changing.
type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) List(ctx context.Context, productID uuid.UUID) ([]Review, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT pr.id, pr.rating, pr.comment, u.full_name, pr.created_at, pr.reply
		FROM product_reviews pr JOIN users u ON u.id = pr.user_id
		WHERE pr.product_id = $1 AND NOT pr.is_hidden ORDER BY pr.created_at DESC LIMIT 50`, productID)
	if err != nil {
		return nil, fmt.Errorf("list reviews: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Review])
}

func (r *Repository) Pending(ctx context.Context, userID uuid.UUID) ([]Pending, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT o.order_code, oi.product_id, MIN(oi.product_name)
		FROM orders o JOIN order_items oi ON oi.order_id = o.id
		WHERE o.user_id = $1 AND o.status = 'HOAN_THANH' AND oi.product_id IS NOT NULL
		  AND NOT EXISTS (SELECT 1 FROM product_reviews pr WHERE pr.order_id = o.id AND pr.product_id = oi.product_id)
		GROUP BY o.order_code, o.created_at, oi.product_id
		ORDER BY o.created_at DESC LIMIT 50`, userID)
	if err != nil {
		return nil, fmt.Errorf("list pending reviews: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Pending])
}

// Create inserts only when the buyer owns a completed order containing the product.
func (r *Repository) Create(ctx context.Context, userID uuid.UUID, in CreateInput) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO product_reviews (product_id, order_id, user_id, rating, comment)
		SELECT oi.product_id, o.id, o.user_id, $4, $5
		FROM orders o JOIN order_items oi ON oi.order_id = o.id
		WHERE o.order_code = $1 AND o.user_id = $2 AND o.status = 'HOAN_THANH' AND oi.product_id = $3
		LIMIT 1
		ON CONFLICT (order_id, product_id) DO NOTHING`, in.OrderCode, userID, in.ProductID, in.Rating, in.Comment)
	if err != nil {
		return false, fmt.Errorf("create review: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

// Manage lists reviews for a shop, or for every shop when shop is nil.
func (r *Repository) Manage(ctx context.Context, shop *uuid.UUID) ([]Managed, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT pr.id, pr.rating, pr.comment, u.full_name, pr.created_at, pr.reply, p.name, s.shop_name, pr.is_hidden
		FROM product_reviews pr
		JOIN users u ON u.id = pr.user_id
		JOIN products p ON p.id = pr.product_id
		JOIN sellers s ON s.id = p.seller_id
		WHERE $1::uuid IS NULL OR p.seller_id = $1
		ORDER BY pr.created_at DESC LIMIT 200`, shop)
	if err != nil {
		return nil, fmt.Errorf("manage reviews: %w", err)
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Managed, error) {
		var m Managed
		err := row.Scan(&m.ID, &m.Rating, &m.Comment, &m.Author, &m.CreatedAt, &m.Reply, &m.ProductName, &m.ShopName, &m.IsHidden)
		return m, err
	})
}

// Reply stores the shop's answer; a review of another shop's product never matches.
func (r *Repository) Reply(ctx context.Context, id, shop uuid.UUID, reply string) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		UPDATE product_reviews pr SET reply = $3 FROM products p
		WHERE pr.id = $1 AND p.id = pr.product_id AND p.seller_id = $2`, id, shop, reply)
	if err != nil {
		return false, fmt.Errorf("reply review: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}

func (r *Repository) SetHidden(ctx context.Context, id uuid.UUID, hidden bool) (bool, error) {
	tag, err := r.pool.Exec(ctx, `UPDATE product_reviews SET is_hidden = $2 WHERE id = $1`, id, hidden)
	if err != nil {
		return false, fmt.Errorf("hide review: %w", err)
	}
	return tag.RowsAffected() == 1, nil
}
