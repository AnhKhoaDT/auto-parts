package chat

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages persistence for support conversations and messages.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a chat Repository backed by pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// EnsureConversation returns an existing ADMIN conversation ID for userID or creates one.
func (r *Repository) EnsureConversation(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	var id uuid.UUID
	err := r.pool.QueryRow(
		ctx,
		`INSERT INTO support_conversations (user_id, conversation_type, seller_id)
		 VALUES ($1, 'ADMIN', NULL)
		 ON CONFLICT (user_id) WHERE conversation_type = 'ADMIN'
		 DO UPDATE SET updated_at = support_conversations.updated_at
		 RETURNING id`,
		userID,
	).Scan(&id)
	if err != nil {
		return uuid.Nil, fmt.Errorf("ensure admin conversation: %w", err)
	}
	return id, nil
}

// EnsureSellerConversation returns or creates the conversation between userID and sellerID.
func (r *Repository) EnsureSellerConversation(ctx context.Context, userID, sellerID uuid.UUID) (uuid.UUID, error) {
	var id uuid.UUID
	err := r.pool.QueryRow(
		ctx,
		`INSERT INTO support_conversations (user_id, conversation_type, seller_id)
		 VALUES ($1, 'SELLER', $2)
		 ON CONFLICT (user_id, seller_id) WHERE conversation_type = 'SELLER'
		 DO UPDATE SET updated_at = support_conversations.updated_at
		 RETURNING id`,
		userID, sellerID,
	).Scan(&id)
	if err != nil {
		return uuid.Nil, fmt.Errorf("ensure seller conversation: %w", err)
	}
	return id, nil
}

// GetConversationByID fetches a single conversation with user, seller, and B2B partner metadata.
func (r *Repository) GetConversationByID(ctx context.Context, convID uuid.UUID) (*Conversation, error) {
	query := `
		SELECT c.id, c.conversation_type, c.seller_id, COALESCE(s.shop_name, ''), COALESCE(s.slug, ''),
		       c.user_id, u.full_name, u.email, COALESCE(u.phone, ''), u.role,
		       g.code, g.name, g.tier, g.status,
		       c.last_message_preview, c.last_message_at, c.unread_admin_count, c.unread_seller_count, c.unread_user_count,
		       c.created_at, c.updated_at
		FROM support_conversations c
		JOIN users u ON u.id = c.user_id
		LEFT JOIN sellers s ON s.id = c.seller_id
		LEFT JOIN LATERAL (
			SELECT code, name, tier, status FROM b2b_garages WHERE user_id = u.id LIMIT 1
		) g ON TRUE
		WHERE c.id = $1
	`
	var c Conversation
	err := r.pool.QueryRow(ctx, query, convID).Scan(
		&c.ID, &c.ConversationType, &c.SellerID, &c.ShopName, &c.ShopSlug,
		&c.UserID, &c.UserName, &c.UserEmail, &c.UserPhone, &c.UserRole,
		&c.PartnerCode, &c.PartnerName, &c.PartnerTier, &c.PartnerStatus,
		&c.LastMessagePreview, &c.LastMessageAt, &c.UnreadAdminCount, &c.UnreadSellerCount, &c.UnreadUserCount,
		&c.CreatedAt, &c.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("get conversation by id: %w", err)
	}
	return &c, nil
}

// ListUserConversations returns the user's ADMIN thread plus all SELLER threads.
func (r *Repository) ListUserConversations(ctx context.Context, userID uuid.UUID) ([]Conversation, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT c.id, c.conversation_type, c.seller_id, COALESCE(s.shop_name, ''), COALESCE(s.slug, ''),
		       c.user_id, u.full_name, u.email, COALESCE(u.phone, ''), u.role,
		       c.last_message_preview, c.last_message_at, c.unread_admin_count, c.unread_seller_count, c.unread_user_count,
		       c.created_at, c.updated_at
		FROM support_conversations c
		JOIN users u ON u.id = c.user_id
		LEFT JOIN sellers s ON s.id = c.seller_id
		WHERE c.user_id = $1
		ORDER BY (c.conversation_type = 'ADMIN') DESC, c.last_message_at DESC
	`, userID)
	if err != nil {
		return nil, fmt.Errorf("list user conversations: %w", err)
	}
	defer rows.Close()

	convs := make([]Conversation, 0)
	for rows.Next() {
		var c Conversation
		if err := rows.Scan(
			&c.ID, &c.ConversationType, &c.SellerID, &c.ShopName, &c.ShopSlug,
			&c.UserID, &c.UserName, &c.UserEmail, &c.UserPhone, &c.UserRole,
			&c.LastMessagePreview, &c.LastMessageAt, &c.UnreadAdminCount, &c.UnreadSellerCount, &c.UnreadUserCount,
			&c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan user conversation: %w", err)
		}
		convs = append(convs, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate user conversations: %w", err)
	}
	return convs, nil
}

// ListSellerConversations returns customer threads belonging exclusively to sellerID.
func (r *Repository) ListSellerConversations(ctx context.Context, sellerID uuid.UUID) ([]Conversation, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT c.id, c.conversation_type, c.seller_id, COALESCE(s.shop_name, ''), COALESCE(s.slug, ''),
		       c.user_id, u.full_name, u.email, COALESCE(u.phone, ''), u.role,
		       c.last_message_preview, c.last_message_at, c.unread_admin_count, c.unread_seller_count, c.unread_user_count,
		       c.created_at, c.updated_at
		FROM support_conversations c
		JOIN users u ON u.id = c.user_id
		JOIN sellers s ON s.id = c.seller_id
		WHERE c.conversation_type = 'SELLER' AND c.seller_id = $1
		ORDER BY c.last_message_at DESC
	`, sellerID)
	if err != nil {
		return nil, fmt.Errorf("list seller conversations: %w", err)
	}
	defer rows.Close()

	convs := make([]Conversation, 0)
	for rows.Next() {
		var c Conversation
		if err := rows.Scan(
			&c.ID, &c.ConversationType, &c.SellerID, &c.ShopName, &c.ShopSlug,
			&c.UserID, &c.UserName, &c.UserEmail, &c.UserPhone, &c.UserRole,
			&c.LastMessagePreview, &c.LastMessageAt, &c.UnreadAdminCount, &c.UnreadSellerCount, &c.UnreadUserCount,
			&c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan seller conversation: %w", err)
		}
		convs = append(convs, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seller conversations: %w", err)
	}
	return convs, nil
}

// ListMessages returns up to limit chronological messages older than before, plus hasMore flag.
func (r *Repository) ListMessages(ctx context.Context, convID uuid.UUID, before *time.Time, limit int) ([]Message, bool, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	query := `
		SELECT m.id, m.conversation_id, m.sender_id, m.sender_role, m.message_type, m.content,
		       m.order_code, m.order_snapshot, m.reply_to_id, m.reply_preview, m.created_at, m.image_urls,
		       COALESCE(o.status, '') AS live_order_status
		FROM support_messages m
		LEFT JOIN orders o ON m.message_type = 'ORDER_CARD' AND o.order_code = m.order_code
		WHERE m.conversation_id = $1
		  AND ($2::timestamptz IS NULL OR m.created_at < $2)
		ORDER BY m.created_at DESC
		LIMIT $3
	`
	rows, err := r.pool.Query(ctx, query, convID, before, limit+1)
	if err != nil {
		return nil, false, fmt.Errorf("list support messages: %w", err)
	}
	defer rows.Close()

	msgs := make([]Message, 0, limit+1)
	for rows.Next() {
		var m Message
		var snapRaw []byte
		var liveOrderStatus string
		if err := rows.Scan(
			&m.ID, &m.ConversationID, &m.SenderID, &m.SenderRole,
			&m.MessageType, &m.Content, &m.OrderCode, &snapRaw, &m.ReplyToID, &m.ReplyPreview, &m.CreatedAt, &m.ImageURLs,
			&liveOrderStatus,
		); err != nil {
			return nil, false, fmt.Errorf("scan support message: %w", err)
		}
		if len(snapRaw) > 0 {
			var snap OrderSnapshot
			if err := json.Unmarshal(snapRaw, &snap); err == nil {
				// Reflect current order status instead of the stale snapshot taken at creation time.
				if liveOrderStatus != "" {
					snap.Status = liveOrderStatus
				}
				m.OrderSnapshot = &snap
			}
		}
		msgs = append(msgs, m)
	}

	hasMore := len(msgs) > limit
	if hasMore {
		msgs = msgs[:limit]
	}
	// Reverse DESC rows into chronological ASC order for UI rendering.
	for i, j := 0, len(msgs)-1; i < j; i, j = i+1, j-1 {
		msgs[i], msgs[j] = msgs[j], msgs[i]
	}
	return msgs, hasMore, nil
}

// GetReplyPreview returns a short text snippet for the referenced message inside convID.
func (r *Repository) GetReplyPreview(ctx context.Context, convID, replyToID uuid.UUID) string {
	var msgType, content, orderCode string
	var images int
	err := r.pool.QueryRow(
		ctx,
		`SELECT message_type, content, order_code, cardinality(image_urls) FROM support_messages WHERE id = $1 AND conversation_id = $2`,
		replyToID, convID,
	).Scan(&msgType, &content, &orderCode, &images)
	if err != nil {
		return ""
	}
	if msgType == "ORDER_CARD" && orderCode != "" {
		return "#" + orderCode
	}
	return previewText(content, images)
}

// MarkReadByUser resets the user's unread counter for the conversation.
func (r *Repository) MarkReadByUser(ctx context.Context, convID uuid.UUID) error {
	if _, err := r.pool.Exec(ctx, `UPDATE support_conversations SET unread_user_count = 0 WHERE id = $1 AND unread_user_count > 0`, convID); err != nil {
		return fmt.Errorf("mark read by user: %w", err)
	}
	return nil
}

// MarkReadByAdmin resets the admin's unread counter for the conversation.
func (r *Repository) MarkReadByAdmin(ctx context.Context, convID uuid.UUID) error {
	if _, err := r.pool.Exec(ctx, `UPDATE support_conversations SET unread_admin_count = 0 WHERE id = $1 AND unread_admin_count > 0`, convID); err != nil {
		return fmt.Errorf("mark read by admin: %w", err)
	}
	return nil
}

// MarkReadBySeller resets the seller's unread counter for the conversation.
func (r *Repository) MarkReadBySeller(ctx context.Context, convID uuid.UUID) error {
	if _, err := r.pool.Exec(ctx, `UPDATE support_conversations SET unread_seller_count = 0 WHERE id = $1 AND unread_seller_count > 0`, convID); err != nil {
		return fmt.Errorf("mark read by seller: %w", err)
	}
	return nil
}

// ListAdminConversations returns support threads filtered by ALL, PARTNER, or UNREAD.
func (r *Repository) ListAdminConversations(ctx context.Context, filter, search string) ([]Conversation, error) {
	query := `
		SELECT c.id, c.user_id, u.full_name, u.email, COALESCE(u.phone, ''), u.role,
		       g.code, g.name, g.tier, g.status,
		       c.last_message_preview, c.last_message_at, c.unread_admin_count, c.unread_user_count,
		       c.created_at, c.updated_at
		FROM support_conversations c
		JOIN users u ON u.id = c.user_id
		LEFT JOIN LATERAL (
			SELECT code, name, tier, status FROM b2b_garages WHERE user_id = u.id LIMIT 1
		) g ON TRUE
		WHERE u.role <> 'ADMIN'
		  AND c.conversation_type = 'ADMIN'
		  AND ($1 = '' OR $1 = 'ALL'
		       OR ($1 = 'PARTNER' AND g.code IS NOT NULL)
		       OR ($1 = 'UNREAD' AND c.unread_admin_count > 0))
		  AND ($2 = '' OR u.full_name ILIKE '%' || $2 || '%'
		       OR u.email ILIKE '%' || $2 || '%'
		       OR COALESCE(u.phone, '') ILIKE '%' || $2 || '%'
		       OR COALESCE(g.code, '') ILIKE '%' || $2 || '%'
		       OR COALESCE(g.name, '') ILIKE '%' || $2 || '%')
		ORDER BY c.last_message_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, strings.ToUpper(strings.TrimSpace(filter)), strings.TrimSpace(search))
	if err != nil {
		return nil, fmt.Errorf("list admin conversations: %w", err)
	}
	defer rows.Close()

	convs := make([]Conversation, 0)
	for rows.Next() {
		var c Conversation
		if err := rows.Scan(
			&c.ID, &c.UserID, &c.UserName, &c.UserEmail, &c.UserPhone, &c.UserRole,
			&c.PartnerCode, &c.PartnerName, &c.PartnerTier, &c.PartnerStatus,
			&c.LastMessagePreview, &c.LastMessageAt, &c.UnreadAdminCount, &c.UnreadUserCount,
			&c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan admin conversation: %w", err)
		}
		convs = append(convs, c)
	}
	return convs, nil
}

// AppendMessage inserts a message and updates conversation preview and unread counters atomically.
func (r *Repository) AppendMessage(
	ctx context.Context,
	convID uuid.UUID,
	senderID *uuid.UUID,
	senderRole, msgType, content, orderCode string,
	snapshot *OrderSnapshot,
	replyToID *uuid.UUID,
	replyPreview string,
	imageURLs []string,
) (*Message, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin append message tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var snapJSON []byte
	if snapshot != nil {
		snapJSON, err = json.Marshal(snapshot)
		if err != nil {
			return nil, fmt.Errorf("marshal order snapshot: %w", err)
		}
	}

	var m Message
	var snapRaw []byte
	err = tx.QueryRow(
		ctx,
		`INSERT INTO support_messages (conversation_id, sender_id, sender_role, message_type, content, order_code, order_snapshot, reply_to_id, reply_preview, image_urls)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 RETURNING id, conversation_id, sender_id, sender_role, message_type, content, order_code, order_snapshot, reply_to_id, reply_preview, created_at, image_urls`,
		convID, senderID, senderRole, msgType, content, orderCode, snapJSON, replyToID, replyPreview, append([]string{}, imageURLs...),
	).Scan(
		&m.ID, &m.ConversationID, &m.SenderID, &m.SenderRole,
		&m.MessageType, &m.Content, &m.OrderCode, &snapRaw, &m.ReplyToID, &m.ReplyPreview, &m.CreatedAt, &m.ImageURLs,
	)
	if err != nil {
		return nil, fmt.Errorf("insert support message: %w", err)
	}
	if len(snapRaw) > 0 {
		var s OrderSnapshot
		if err := json.Unmarshal(snapRaw, &s); err == nil {
			m.OrderSnapshot = &s
		}
	}

	preview := previewText(content, len(imageURLs))
	if msgType == "ORDER_CARD" && orderCode != "" {
		preview = "#" + orderCode
	}

	adminInc := 0
	sellerInc := 0
	userInc := 0
	if senderRole == "ADMIN" || senderRole == "SELLER" {
		userInc = 1
	} else {
		var convType string
		if err := tx.QueryRow(ctx, `SELECT conversation_type FROM support_conversations WHERE id = $1`, convID).Scan(&convType); err == nil && convType == "SELLER" {
			sellerInc = 1
		} else {
			adminInc = 1
		}
	}

	if _, err := tx.Exec(
		ctx,
		`UPDATE support_conversations
		 SET last_message_preview = $2,
		     last_message_at = $3,
		     unread_admin_count = unread_admin_count + $4,
		     unread_seller_count = unread_seller_count + $5,
		     unread_user_count = unread_user_count + $6,
		     updated_at = NOW()
		 WHERE id = $1`,
		convID, preview, m.CreatedAt, adminInc, sellerInc, userInc,
	); err != nil {
		return nil, fmt.Errorf("update conversation summary: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit append message tx: %w", err)
	}
	return &m, nil
}
