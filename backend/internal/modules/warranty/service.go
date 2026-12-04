package warranty

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// Service orchestrates electronic warranty creation, lookup, and activation.
type Service struct {
	repo *Repository
}

// NewService constructs a warranty Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// CreateForOrder generates warranty records when a new order is placed.
func (s *Service) CreateForOrder(ctx context.Context, orderID uuid.UUID) error {
	return s.repo.CreateForOrder(ctx, orderID)
}

// Lookup returns matching warranty records by warranty code or order code.
func (s *Service) Lookup(ctx context.Context, code string) ([]Warranty, error) {
	return s.repo.Lookup(ctx, code)
}

// ListByUser returns all warranty records belonging to userID.
func (s *Service) ListByUser(ctx context.Context, userID uuid.UUID) ([]Warranty, error) {
	return s.repo.ListByUser(ctx, userID)
}

// Activate validates vehicle fields and activates a PENDING warranty sticker.
func (s *Service) Activate(ctx context.Context, code string, in ActivateInput) (*Warranty, error) {
	if strings.TrimSpace(in.LicensePlate) == "" {
		return nil, fmt.Errorf("license plate is required")
	}
	return s.repo.Activate(ctx, code, in)
}
