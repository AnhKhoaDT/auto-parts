package audit

import (
	"context"
	"log/slog"
	"time"
)

// Service coordinates non-blocking audit recording and paginated log retrieval.
type Service struct {
	repo *Repository
}

// NewService constructs a new audit Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// Log records an audit entry asynchronously so caller latency is never impacted.
func (s *Service) Log(in CreateLogInput) {
	if s == nil || s.repo == nil {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := s.repo.Insert(ctx, in); err != nil {
			slog.Warn("failed to write audit log", "action", in.Action, "error", err)
		}
	}()
}

// List retrieves paginated system audit logs with optional filters.
func (s *Service) List(ctx context.Context, f ListFilter) (*PaginatedAuditLogs, error) {
	return s.repo.List(ctx, f)
}
