package chat

import (
	"time"

	"github.com/google/uuid"
)

// OrderSnapshot stores summary metadata for an order card posted into chat.
type OrderSnapshot struct {
	OrderCode     string `json:"order_code"`
	TotalAmount   int64  `json:"total_amount"`
	Status        string `json:"status"`
	PaymentMethod string `json:"payment_method"`
	ItemsCount    int    `json:"items_count"`
	CreatedAt     string `json:"created_at"`
}

// Conversation represents a customer thread with Admin or a specific Seller.
type Conversation struct {
	ID                 uuid.UUID  `json:"id"`
	ConversationType   string     `json:"conversation_type"`
	SellerID           *uuid.UUID `json:"seller_id,omitempty"`
	ShopName           string     `json:"shop_name,omitempty"`
	ShopSlug           string     `json:"shop_slug,omitempty"`
	UserID             uuid.UUID  `json:"user_id"`
	UserName           string     `json:"user_name"`
	UserEmail          string     `json:"user_email"`
	UserPhone          string     `json:"user_phone"`
	UserRole           string     `json:"user_role"`
	PartnerCode        *string    `json:"partner_code,omitempty"`
	PartnerName        *string    `json:"partner_name,omitempty"`
	PartnerTier        *string    `json:"partner_tier,omitempty"`
	PartnerStatus      *string    `json:"partner_status,omitempty"`
	LastMessagePreview string     `json:"last_message_preview"`
	LastMessageAt      time.Time  `json:"last_message_at"`
	UnreadAdminCount   int        `json:"unread_admin_count"`
	UnreadSellerCount  int        `json:"unread_seller_count"`
	UnreadUserCount    int        `json:"unread_user_count"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

// Message represents a single text or order-card entry inside a conversation.
type Message struct {
	ID             uuid.UUID      `json:"id"`
	ConversationID uuid.UUID      `json:"conversation_id"`
	SenderID       *uuid.UUID     `json:"sender_id,omitempty"`
	SenderRole     string         `json:"sender_role"`
	MessageType    string         `json:"message_type"`
	Content        string         `json:"content"`
	ImageURLs      []string       `json:"image_urls,omitempty"`
	OrderCode      string         `json:"order_code,omitempty"`
	OrderSnapshot  *OrderSnapshot `json:"order_snapshot,omitempty"`
	ReplyToID      *uuid.UUID     `json:"reply_to_id,omitempty"`
	ReplyPreview   string         `json:"reply_preview,omitempty"`
	CreatedAt      time.Time      `json:"created_at"`
}

// SendMessageInput defines the request body for posting a chat message.
type SendMessageInput struct {
	Content   string     `json:"content"`
	ImageURLs []string   `json:"image_urls,omitempty"`
	OrderCode string     `json:"order_code,omitempty"`
	ReplyToID *uuid.UUID `json:"reply_to_id,omitempty"`
}
