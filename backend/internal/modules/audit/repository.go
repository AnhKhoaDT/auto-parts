package audit

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository manages PostgreSQL persistence for system audit logs.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository creates an audit log repository backed by pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// Insert persists an audit log entry asynchronously or synchronously.
func (r *Repository) Insert(ctx context.Context, in CreateLogInput) error {
	var metaBytes []byte
	if in.Metadata != nil {
		metaBytes, _ = json.Marshal(in.Metadata)
	}
	status := in.Status
	if status == "" {
		status = "SUCCESS"
	}
	role := in.ActorRole
	if role == "" {
		role = "SYSTEM"
	}

	query := `
		INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, description, metadata, ip_address, status, created_at, subject_user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
	`
	_, err := r.pool.Exec(ctx, query,
		uuid.New(), in.ActorID, in.ActorEmail, role, in.Action,
		in.EntityType, in.EntityID, in.Description, metaBytes, in.IPAddress, status, time.Now().UTC(), in.SubjectUserID,
	)
	if err != nil {
		return fmt.Errorf("insert audit log: %w", err)
	}
	return nil
}

// Every filter is optional; $5 pins the rows to one account (as actor or subject) and $7 is exclusive.
const logFilter = `
	WHERE ($1 = '' OR action = $1)
	  AND ($2 = '' OR actor_role = $2)
	  AND ($3 = '' OR entity_type = $3)
	  AND ($4 = '' OR actor_email ILIKE '%' || $4 || '%' OR description ILIKE '%' || $4 || '%' OR entity_id ILIKE '%' || $4 || '%')
	  AND ($5::uuid IS NULL OR actor_id = $5 OR subject_user_id = $5)
	  AND ($6::timestamptz IS NULL OR created_at >= $6)
	  AND ($7::timestamptz IS NULL OR created_at < $7)
`

// List returns paginated audit logs (default 50 per page) with optional filters.
func (r *Repository) List(ctx context.Context, f ListFilter) (*PaginatedAuditLogs, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 50
	}
	offset := (f.Page - 1) * f.Limit

	var (
		total             int
		items             = make([]AuditLog, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `SELECT COUNT(*) FROM audit_logs` + logFilter
		if err := r.pool.QueryRow(ctx, countQuery, f.Action, f.ActorRole, f.EntityType, f.Search, f.ActorID, f.From, f.To).Scan(&total); err != nil {
			countErr = fmt.Errorf("count audit logs: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		dataQuery := `
			SELECT id, actor_id, actor_email, actor_role, action, entity_type, entity_id, description, metadata, ip_address, status, created_at
			FROM audit_logs` + logFilter + `
			ORDER BY created_at DESC
			LIMIT $8 OFFSET $9
		`
		rows, err := r.pool.Query(ctx, dataQuery, f.Action, f.ActorRole, f.EntityType, f.Search, f.ActorID, f.From, f.To, f.Limit, offset)
		if err != nil {
			listErr = fmt.Errorf("query audit logs: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var item AuditLog
			var metaBytes []byte
			err := rows.Scan(
				&item.ID, &item.ActorID, &item.ActorEmail, &item.ActorRole, &item.Action,
				&item.EntityType, &item.EntityID, &item.Description, &metaBytes,
				&item.IPAddress, &item.Status, &item.CreatedAt,
			)
			if err != nil {
				listErr = fmt.Errorf("scan audit log: %w", err)
				return
			}
			if len(metaBytes) > 0 {
				_ = json.Unmarshal(metaBytes, &item.Metadata)
			}
			items = append(items, item)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	totalPages := int(math.Ceil(float64(total) / float64(f.Limit)))
	if totalPages < 1 {
		totalPages = 1
	}

	return &PaginatedAuditLogs{
		Items:      items,
		Total:      total,
		Page:       f.Page,
		Limit:      f.Limit,
		TotalPages: totalPages,
	}, nil
}
