package b2b

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Cache defines Redis key-value operations for B2B domain.
type Cache interface {
	GetJSON(ctx context.Context, key string, dest interface{}) (bool, error)
	SetJSON(ctx context.Context, key string, val interface{}, ttl time.Duration) error
	Del(ctx context.Context, keys ...string) error
	FlushPattern(ctx context.Context, pattern string) error
}

// Service encapsulates business validation and transactions for B2B network.
type Service struct {
	repo  *Repository
	cache Cache
}

// NewService constructs a new B2B business service with repository and cache.
func NewService(repo *Repository, cache Cache) *Service {
	return &Service{repo: repo, cache: cache}
}

// GetMetrics returns aggregated debt, limits, provinces, and paginated garages.
func (s *Service) GetMetrics(ctx context.Context, status, province, search string, page, limit int) (*B2BMetrics, error) {
	return s.repo.GetMetrics(ctx, status, province, search, page, limit)
}

// GetGarageDetail returns full garage profile and recent order history.
func (s *Service) GetGarageDetail(ctx context.Context, id uuid.UUID) (*GarageDetail, error) {
	return s.repo.GetGarageDetail(ctx, id)
}

// CreateGarage validates and creates a verified garage partner.
func (s *Service) CreateGarage(ctx context.Context, in CreateGarageInput) (*Garage, error) {
	if err := normalizeCreateGarage(&in); err != nil {
		return nil, err
	}
	res, err := s.repo.CreateGarage(ctx, in)
	err = mapGarageDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "b2b:metrics:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateGarage modifies partner garage attributes and invalidates caches.
func (s *Service) UpdateGarage(ctx context.Context, id uuid.UUID, in UpdateGarageInput) (*Garage, error) {
	if err := normalizeUpdateGarage(&in); err != nil {
		return nil, err
	}
	res, err := s.repo.UpdateGarage(ctx, id, in)
	err = mapGarageDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "b2b:metrics:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateGarageStatus updates active status and invalidates relevant caches.
func (s *Service) UpdateGarageStatus(ctx context.Context, id uuid.UUID, status string) error {
	status = strings.ToUpper(strings.TrimSpace(status))
	if !validStatuses[status] {
		return invalidGarage("status must be ACTIVE, SUSPENDED or PENDING")
	}
	err := s.repo.UpdateGarageStatus(ctx, id, status)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "b2b:metrics:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetGarageByUserID returns the B2B garage profile for an authenticated GARAGE user.
func (s *Service) GetGarageByUserID(ctx context.Context, userID uuid.UUID) (*Garage, error) {
	return s.repo.GetGarageByUserID(ctx, userID)
}

// ListUnlinkedGarageUsers returns GARAGE accounts waiting to be onboarded as B2B partners.
func (s *Service) ListUnlinkedGarageUsers(ctx context.Context) ([]UnlinkedGarageUser, error) {
	return s.repo.ListUnlinkedGarageUsers(ctx)
}
