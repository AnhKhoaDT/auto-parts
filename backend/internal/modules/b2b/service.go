package b2b

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// Service encapsulates business validation and transactions for B2B network.
type Service struct {
	repo *Repository
}

// NewService constructs a new B2B business service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// ListGarages returns partner garages filtered by standing status.
func (s *Service) ListGarages(ctx context.Context, status string) ([]Garage, error) {
	return s.repo.ListGarages(ctx, status)
}

// GetMetrics returns aggregated debt, limits, and garage count.
func (s *Service) GetMetrics(ctx context.Context) (*B2BMetrics, error) {
	return s.repo.GetMetrics(ctx)
}

// CreateGarage validates and creates a verified garage partner.
func (s *Service) CreateGarage(ctx context.Context, in CreateGarageInput) (*Garage, error) {
	if in.Name == "" || in.Phone == "" {
		return nil, fmt.Errorf("garage name and phone are required")
	}
	if in.Tier == "" {
		in.Tier = "GOLD"
	}
	if in.DiscountPercent <= 0 {
		in.DiscountPercent = 15
	}
	if in.CreditLimit <= 0 {
		in.CreditLimit = 50000000
	}
	return s.repo.CreateGarage(ctx, in)
}

// UpdateGarageStatus updates active status.
func (s *Service) UpdateGarageStatus(ctx context.Context, id uuid.UUID, status string) error {
	return s.repo.UpdateGarageStatus(ctx, id, status)
}
