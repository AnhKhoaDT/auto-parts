package quote

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

// ErrEmptyQuoteFields is returned when required submission fields are missing.
var ErrEmptyQuoteFields = errors.New("garage name, phone and part list are required")

// QuoteRequest represents a technical parts quote inquiry from a garage or customer.
type QuoteRequest struct {
	ID          uuid.UUID  `json:"id"`
	Code        string     `json:"code"`
	GarageName  string     `json:"garageName"`
	Phone       string     `json:"phone"`
	VehicleInfo string     `json:"vehicleInfo"`
	PartList    string     `json:"partList"`
	IsUrgent    bool       `json:"isUrgent"`
	ImageUrls   []string   `json:"imageUrls"`
	Status      string     `json:"status"`
	AdminReply  *string    `json:"adminReply,omitempty"`
	RepliedAt   *time.Time `json:"repliedAt,omitempty"`
	UserID      *uuid.UUID `json:"userId,omitempty"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
}

// CreateQuoteInput holds validated fields for a new quote submission.
type CreateQuoteInput struct {
	GarageName  string
	Phone       string
	VehicleInfo string
	PartList    string
	IsUrgent    bool
}

// UpdateQuoteStatusInput carries new status and optional admin reply.
type UpdateQuoteStatusInput struct {
	Status     string `json:"status"`
	AdminReply string `json:"adminReply"`
}

// PaginatedQuotes wraps paginated admin quote request results.
type PaginatedQuotes struct {
	Quotes     []QuoteRequest `json:"quotes"`
	Total      int            `json:"total"`
	Page       int            `json:"page"`
	Limit      int            `json:"limit"`
	TotalPages int            `json:"totalPages"`
}
