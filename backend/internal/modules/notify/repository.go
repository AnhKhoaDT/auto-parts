package notify

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository stores notifications. shortcut: it reads orders and shops directly, pass them in if those schemas start changing.
type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) Order(ctx context.Context, code string) (Order, error) {
	var o Order
	err := r.pool.QueryRow(ctx, `
		SELECT o.order_code, o.status, o.total_amount, o.user_id, s.id, s.user_id
		FROM orders o JOIN sellers s ON s.id = o.seller_id WHERE o.order_code = $1`, code,
	).Scan(&o.Code, &o.Status, &o.Total, &o.CustomerID, &o.SellerID, &o.OwnerID)
	if err != nil {
		return Order{}, fmt.Errorf("load notified order: %w", err)
	}
	return o, nil
}

// LowStock lists the order's products that are at or under their restock threshold.
func (r *Repository) LowStock(ctx context.Context, code string) ([]map[string]any, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT p.name, p.stock_quantity
		FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id
		WHERE o.order_code = $1 AND p.stock_quantity <= p.min_stock_threshold`, code)
	if err != nil {
		return nil, fmt.Errorf("check low stock: %w", err)
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (map[string]any, error) {
		var name string
		var stock int
		err := row.Scan(&name, &stock)
		return map[string]any{"name": name, "stock": stock}, err
	})
}

// ProductOwner returns the shop and owner account that should hear about a product.
func (r *Repository) ProductOwner(ctx context.Context, productID uuid.UUID) (uuid.UUID, *uuid.UUID, string, error) {
	var (
		sellerID uuid.UUID
		owner    *uuid.UUID
		name     string
	)
	err := r.pool.QueryRow(ctx, `
		SELECT s.id, s.user_id, p.name FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.id = $1`, productID,
	).Scan(&sellerID, &owner, &name)
	if err != nil {
		return uuid.Nil, nil, "", fmt.Errorf("load product owner: %w", err)
	}
	return sellerID, owner, name, nil
}

func (r *Repository) Add(ctx context.Context, userID uuid.UUID, audience, kind string, data map[string]any) error {
	if _, err := r.pool.Exec(ctx, `INSERT INTO user_notifications (user_id, audience, type, data) VALUES ($1, $2, $3, $4)`, userID, audience, kind, data); err != nil {
		return fmt.Errorf("add notification: %w", err)
	}
	return nil
}

func (r *Repository) AddAdmin(ctx context.Context, title, message, tab string) error {
	if _, err := r.pool.Exec(ctx, `INSERT INTO admin_notifications (type, title, message, link_tab) VALUES ('order', $1, $2, $3)`, title, message, tab); err != nil {
		return fmt.Errorf("add admin notification: %w", err)
	}
	return nil
}

func (r *Repository) List(ctx context.Context, userID uuid.UUID, audience string) ([]Notification, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, type, data, is_read, created_at FROM user_notifications
		WHERE user_id = $1 AND audience = $2 ORDER BY created_at DESC LIMIT 50`, userID, audience)
	if err != nil {
		return nil, fmt.Errorf("list notifications: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Notification])
}

// SetRead toggles one notification, or marks all read when id is nil; rows of other users never match.
func (r *Repository) SetRead(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE user_notifications SET is_read = CASE WHEN $3::uuid IS NULL THEN TRUE ELSE NOT is_read END
		WHERE user_id = $1 AND audience = $2 AND ($3::uuid IS NULL OR id = $3)`, userID, audience, id)
	if err != nil {
		return fmt.Errorf("mark notification: %w", err)
	}
	return nil
}

// Delete removes one notification, or all of them when id is nil.
func (r *Repository) Delete(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error {
	if _, err := r.pool.Exec(ctx, `DELETE FROM user_notifications WHERE user_id = $1 AND audience = $2 AND ($3::uuid IS NULL OR id = $3)`, userID, audience, id); err != nil {
		return fmt.Errorf("delete notification: %w", err)
	}
	return nil
}
