package audit

import (
	"time"

	"github.com/google/uuid"
)

// AuditLog represents an immutable system activity or admin interaction record.
type AuditLog struct {
	ID          uuid.UUID      `json:"id"`
	ActorID     *uuid.UUID     `json:"actorId,omitempty"`
	ActorEmail  string         `json:"actorEmail"`
	ActorRole   string         `json:"actorRole"`
	Action      string         `json:"action"`
	EntityType  string         `json:"entityType"`
	EntityID    string         `json:"entityId"`
	Description string         `json:"description"`
	Metadata    map[string]any `json:"metadata,omitempty"`
	IPAddress   string         `json:"ipAddress"`
	Status      string         `json:"status"`
	CreatedAt   time.Time      `json:"createdAt"`
}

// CreateLogInput defines fields required to record a new audit entry.
type CreateLogInput struct {
	ActorID     *uuid.UUID
	ActorEmail  string
	ActorRole   string
	Action      string
	EntityType  string
	EntityID    string
	Description string
	Metadata    map[string]any
	IPAddress   string
	Status      string
	// SubjectUserID is the account acted upon, when an admin changes someone else's data.
	SubjectUserID *uuid.UUID
}

// ListFilter defines pagination and filtering criteria for audit log queries.
type ListFilter struct {
	Page       int
	Limit      int
	Action     string
	ActorRole  string
	EntityType string
	Search     string
	ActorID    *uuid.UUID
	From       *time.Time
	To         *time.Time
}

// PaginatedAuditLogs wraps paginated audit entries with total metadata.
type PaginatedAuditLogs struct {
	Items      []AuditLog `json:"items"`
	Total      int        `json:"total"`
	Page       int        `json:"page"`
	Limit      int        `json:"limit"`
	TotalPages int        `json:"totalPages"`
}
