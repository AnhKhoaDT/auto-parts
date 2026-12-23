// Command e2eclean deletes rows created by E2E runs and restores stock, debt and counters.
// Usage: e2eclean -since <RFC3339> [-dry-run]. Only rows created at or after -since are touched,
// plus anything owned by an e2e* user. Seed rows (uuid v5 ids) are never deleted.
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

type step struct{ label, sql string }

const (
	e2eUsers = `(SELECT id FROM users WHERE email ~* '^e2e')`
	junkOrd  = `(SELECT id FROM orders WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers + `)`
	junkConv = `(SELECT id FROM support_conversations WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers + `)`
	junkWar  = `(SELECT id FROM warranties WHERE order_id IN ` + junkOrd + ` OR user_id IN ` + e2eUsers + `)`
	junkClm  = `(SELECT id FROM warranty_claims WHERE warranty_id IN ` + junkWar + ` OR user_id IN ` + e2eUsers + `
		OR (created_at >= $1 AND substr(id::text,15,1) <> '5'))`
	junkCmt = `(SELECT id FROM post_comments WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers + `)`
)

// restoreSQL runs before the deletes: it returns sold units of junk non-cancelled orders to stock.
var restoreSQL = []step{
	{"restore tier stock (tier items)", `UPDATE product_tiers t SET stock_quantity = t.stock_quantity + x.q, updated_at = NOW()
		FROM (SELECT oi.tier_id, SUM(oi.quantity) q FROM order_items oi JOIN orders o ON o.id = oi.order_id
			WHERE oi.tier_id IS NOT NULL AND o.status <> 'DA_HUY' AND o.id IN ` + junkOrd + ` GROUP BY oi.tier_id) x WHERE x.tier_id = t.id`},
	{"restore tier stock (product items)", `UPDATE product_tiers t SET stock_quantity = t.stock_quantity + x.q, updated_at = NOW()
		FROM (SELECT oi.product_id, SUM(oi.quantity) q FROM order_items oi JOIN orders o ON o.id = oi.order_id
			WHERE oi.tier_id IS NULL AND oi.product_id IS NOT NULL AND o.status <> 'DA_HUY' AND o.id IN ` + junkOrd + ` GROUP BY oi.product_id) x
		WHERE t.id = (SELECT id FROM product_tiers WHERE product_id = x.product_id ORDER BY stock_quantity DESC, id LIMIT 1)`},
}

var deleteSQL = []step{
	{"order_status_history", `DELETE FROM order_status_history WHERE order_id IN ` + junkOrd},
	{"warranty_claim_history", `DELETE FROM warranty_claim_history WHERE claim_id IN ` + junkClm},
	{"warranty_claims", `DELETE FROM warranty_claims WHERE id IN ` + junkClm},
	{"warranties", `DELETE FROM warranties WHERE id IN ` + junkWar},
	{"order_items", `DELETE FROM order_items WHERE order_id IN ` + junkOrd},
	{"orders", `DELETE FROM orders WHERE id IN ` + junkOrd},
	{"coupons", `DELETE FROM coupons WHERE code ~* '^e2e' OR (created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"quote_requests", `DELETE FROM quote_requests WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers + ` OR garage_name ~* '^(gara )?e2e'`},
	{"support_messages", `DELETE FROM support_messages WHERE conversation_id IN ` + junkConv + ` OR (created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"support_conversations", `DELETE FROM support_conversations WHERE id IN ` + junkConv},
	{"community_comment_likes", `DELETE FROM community_comment_likes WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers + ` OR comment_id IN ` + junkCmt},
	{"post_comments", `DELETE FROM post_comments WHERE id IN ` + junkCmt + ` OR parent_id IN ` + junkCmt},
	{"community_post_likes", `DELETE FROM community_post_likes WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR user_id IN ` + e2eUsers},
	{"community_posts", `DELETE FROM community_posts WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR title ~* '^e2e'`},
	{"vehicle_service_logs", `DELETE FROM vehicle_service_logs WHERE user_id IN ` + e2eUsers + ` OR (created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"user_vehicles", `DELETE FROM user_vehicles WHERE user_id IN ` + e2eUsers + ` OR (created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"b2b_garages", `DELETE FROM b2b_garages WHERE user_id IN ` + e2eUsers + ` OR name ~* 'e2e' OR (created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"product_vehicle_compatibilities", `DELETE FROM product_vehicle_compatibilities WHERE product_id IN (SELECT id FROM products WHERE created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"product_tiers", `DELETE FROM product_tiers WHERE product_id IN (SELECT id FROM products WHERE created_at >= $1 AND substr(id::text,15,1) <> '5')`},
	{"products", `DELETE FROM products WHERE created_at >= $1 AND substr(id::text,15,1) <> '5'`},
	{"brands", `DELETE FROM brands WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR name ~* '^(brand )?e2e'`},
	{"marketing_banners", `DELETE FROM marketing_banners WHERE created_at >= $1 AND substr(id::text,15,1) <> '5'`},
	{"password_reset_otps", `DELETE FROM password_reset_otps WHERE created_at >= $1 OR user_id IN ` + e2eUsers + ` OR status <> 'PENDING' OR expires_at < NOW()`},
	{"refresh_tokens", `DELETE FROM refresh_tokens WHERE user_id IN ` + e2eUsers + ` OR expires_at < NOW() OR revoked_at IS NOT NULL
		OR (created_at >= $1 AND user_id IN (SELECT id FROM users WHERE role <> 'ADMIN'))`},
	{"audit_logs", `DELETE FROM audit_logs WHERE (created_at >= $1 AND substr(id::text,15,1) <> '5') OR actor_id IN ` + e2eUsers},
	{"admin_notifications", `DELETE FROM admin_notifications WHERE created_at >= $1`},
	{"users", `DELETE FROM users WHERE email ~* '^e2e'`},
}

// reconcileSQL recomputes every derived counter from the remaining rows.
var reconcileSQL = []step{
	{"reconcile tier reserved", `UPDATE product_tiers t SET reserved_quantity = COALESCE((SELECT SUM(oi.quantity) FROM order_items oi
		JOIN orders o ON o.id = oi.order_id WHERE oi.tier_id = t.id AND o.status = 'CHO_THANH_TOAN'), 0)`},
	{"reconcile product stock", `UPDATE products p SET stock_quantity = x.stock, reserved_quantity = x.reserved
		FROM (SELECT product_id, SUM(stock_quantity) stock, SUM(reserved_quantity) reserved FROM product_tiers GROUP BY product_id) x WHERE x.product_id = p.id`},
	{"reconcile coupon used_count", `UPDATE coupons c SET used_count = (SELECT COUNT(*) FROM orders o WHERE o.coupon_code = c.code)`},
	{"reconcile garage debt", `UPDATE b2b_garages g SET current_debt = COALESCE((SELECT SUM(total_amount) FROM orders o
		WHERE o.garage_id = g.id AND o.payment_method = 'DEBT' AND o.status <> 'DA_HUY'), 0), updated_at = NOW()`},
	{"reconcile post likes", `UPDATE community_posts p SET likes_count = (SELECT COUNT(*) FROM community_post_likes l WHERE l.post_id = p.id)`},
	{"reconcile comment likes", `UPDATE post_comments c SET likes_count = (SELECT COUNT(*) FROM community_comment_likes l WHERE l.comment_id = c.id)`},
	{"reconcile chat preview", `UPDATE support_conversations c SET
		last_message_preview = COALESCE((SELECT left(m.content, 120) FROM support_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1), ''),
		last_message_at = COALESCE((SELECT MAX(m.created_at) FROM support_messages m WHERE m.conversation_id = c.id), c.last_message_at)
		WHERE c.updated_at >= $1 OR c.last_message_preview ~* 'e2e'`},
}

func main() {
	since := flag.String("since", "", "RFC3339 start of the run window (required)")
	dry := flag.Bool("dry-run", false, "roll back instead of commit")
	flag.Parse()
	t, err := time.Parse(time.RFC3339, *since)
	if err != nil {
		fmt.Println("e2eclean: -since must be RFC3339:", err)
		os.Exit(2)
	}
	_ = godotenv.Load()
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		fmt.Println("e2eclean: connect:", err)
		os.Exit(1)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		fmt.Println("e2eclean: begin:", err)
		os.Exit(1)
	}
	defer tx.Rollback(ctx)
	if err := run(ctx, tx, t); err != nil {
		fmt.Println("e2eclean:", err)
		os.Exit(1)
	}
	if *dry {
		fmt.Println("dry run: rolled back")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		fmt.Println("e2eclean: commit:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, tx pgx.Tx, since time.Time) error {
	for _, group := range [][]step{restoreSQL, deleteSQL, reconcileSQL} {
		for _, s := range group {
			var args []any
			if strings.Contains(s.sql, "$1") {
				args = []any{since}
			}
			tag, err := tx.Exec(ctx, s.sql, args...)
			if err != nil {
				return fmt.Errorf("%s: %w", s.label, err)
			}
			fmt.Printf("%-36s %d\n", s.label, tag.RowsAffected())
		}
	}
	return nil
}
