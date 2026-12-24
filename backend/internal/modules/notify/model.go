package notify

import (
	"time"

	"github.com/google/uuid"
)

// Notification is stored as a type plus values, so each portal renders it in its own language.
type Notification struct {
	ID        uuid.UUID      `json:"id"`
	Type      string         `json:"type"`
	Data      map[string]any `json:"data"`
	IsRead    bool           `json:"is_read"`
	CreatedAt time.Time      `json:"created_at"`
}

// Order is what the notification rules need to know about one order.
type Order struct {
	Code       string
	Status     string
	Total      int64
	CustomerID *uuid.UUID
	SellerID   uuid.UUID
	OwnerID    *uuid.UUID
}
