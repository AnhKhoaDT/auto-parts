package review

import (
	"time"

	"github.com/google/uuid"
)

// Review is one buyer's rating of a product from a completed order.
type Review struct {
	ID        uuid.UUID `json:"id"`
	Rating    int       `json:"rating"`
	Comment   string    `json:"comment"`
	Author    string    `json:"author"`
	CreatedAt time.Time `json:"created_at"`
	Reply     string    `json:"reply"`
}

// Managed is a review as the shop and admin screens see it.
type Managed struct {
	Review
	ProductName string `json:"product_name"`
	ShopName    string `json:"shop_name"`
	IsHidden    bool   `json:"is_hidden"`
}

// Pending is a bought product still waiting for its review.
type Pending struct {
	OrderCode   string    `json:"order_code"`
	ProductID   uuid.UUID `json:"product_id"`
	ProductName string    `json:"product_name"`
}

// CreateInput is the buyer's submission.
type CreateInput struct {
	OrderCode string    `json:"order_code"`
	ProductID uuid.UUID `json:"product_id"`
	Rating    int       `json:"rating"`
	Comment   string    `json:"comment"`
}
