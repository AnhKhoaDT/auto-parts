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
	in.ActorEmail = clip(in.ActorEmail, 255)
	in.Action = clip(in.Action, 100)
	in.EntityType = clip(in.EntityType, 50)
	in.EntityID = clip(in.EntityID, 100)
	in.IPAddress = clip(in.IPAddress, 64)
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := s.repo.Insert(ctx, in); err != nil {
			slog.Warn("failed to write audit log", "action", in.Action, "error", err)
		}
	}()
}

// clip truncates s to at most n runes to fit varchar columns.
func clip(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// List retrieves paginated system audit logs with optional filters.
func (s *Service) List(ctx context.Context, f ListFilter) (*PaginatedAuditLogs, error) {
	return s.repo.List(ctx, f)
}

// Notify inserts an admin_notifications record for the bell icon.
func (s *Service) Notify(ctx context.Context, notifType, title, message, linkTab string) {
	_ = s.repo.InsertNotification(ctx, notifType, title, message, linkTab)
}
