package quote

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository handles PostgreSQL operations for quote requests.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a quote Repository backed by pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

const quoteSelectCols = `
	id, code, garage_name, phone, vehicle_info, part_list, is_urgent, image_urls,
	status, admin_reply, replied_at, user_id, created_at, updated_at
`

func scanQuote(scan func(dest ...any) error) (QuoteRequest, error) {
	var q QuoteRequest
	var vehicleInfo *string
	var imageURLsRaw []byte
	err := scan(
		&q.ID, &q.Code, &q.GarageName, &q.Phone, &vehicleInfo, &q.PartList,
		&q.IsUrgent, &imageURLsRaw, &q.Status, &q.AdminReply, &q.RepliedAt,
		&q.UserID, &q.CreatedAt, &q.UpdatedAt,
	)
	if err != nil {
		return q, err
	}
	if vehicleInfo != nil {
		q.VehicleInfo = *vehicleInfo
	}
	if len(imageURLsRaw) > 0 {
		_ = json.Unmarshal(imageURLsRaw, &q.ImageUrls)
	}
	if q.ImageUrls == nil {
		q.ImageUrls = []string{}
	}
	return q, nil
}

// CreateQuoteRequest inserts a new quote and returns the full record.
func (r *Repository) CreateQuoteRequest(ctx context.Context, input CreateQuoteInput, imageURLs []string, userID *uuid.UUID, code string) (*QuoteRequest, error) {
	urlsJSON, err := json.Marshal(imageURLs)
	if err != nil {
		urlsJSON = []byte("[]")
	}
	var vehicleInfo *string
	if input.VehicleInfo != "" {
		vehicleInfo = &input.VehicleInfo
	}
	query := `
		INSERT INTO quote_requests (code, garage_name, phone, vehicle_info, part_list, is_urgent, image_urls, user_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING ` + quoteSelectCols
	q, err := scanQuote(r.pool.QueryRow(ctx, query,
		code, input.GarageName, input.Phone, vehicleInfo, input.PartList,
		input.IsUrgent, urlsJSON, userID,
	).Scan)
	if err != nil {
		return nil, fmt.Errorf("create quote request: %w", err)
	}
	return &q, nil
}

// ListUserQuotes returns recent quote requests submitted by a user.
func (r *Repository) ListUserQuotes(ctx context.Context, userID uuid.UUID) ([]QuoteRequest, error) {
	query := `
		SELECT ` + quoteSelectCols + `
		FROM quote_requests
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 50
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("list user quotes: %w", err)
	}
	defer rows.Close()
	list := make([]QuoteRequest, 0)
	for rows.Next() {
		q, err := scanQuote(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan quote: %w", err)
		}
		list = append(list, q)
	}
	return list, nil
}

// ListAdminQuotes returns paginated quotes with optional status and search filters.
func (r *Repository) ListAdminQuotes(ctx context.Context, status, search string, page, limit int) (*PaginatedQuotes, error) {
	args := []any{}
	conds := []string{}
	idx := 1
	if status != "" {
		conds = append(conds, fmt.Sprintf("status = $%d", idx))
		args = append(args, status)
		idx++
	}
	if search != "" {
		// same $N can appear twice in a query
		conds = append(conds, fmt.Sprintf("(garage_name ILIKE $%d OR phone ILIKE $%d)", idx, idx))
		args = append(args, "%"+search+"%")
		idx++
	}
	where := ""
	if len(conds) > 0 {
		where = "WHERE " + strings.Join(conds, " AND ")
	}
	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM quote_requests "+where, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count quotes: %w", err)
	}
	offset := (page - 1) * limit
	args = append(args, limit, offset)
	dataQuery := fmt.Sprintf(`
		SELECT `+quoteSelectCols+`
		FROM quote_requests
		%s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d
	`, where, idx, idx+1)
	rows, err := r.pool.Query(ctx, dataQuery, args...)
	if err != nil {
		return nil, fmt.Errorf("list admin quotes: %w", err)
	}
	defer rows.Close()
	list := make([]QuoteRequest, 0)
	for rows.Next() {
		q, err := scanQuote(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan quote: %w", err)
		}
		list = append(list, q)
	}
	totalPages := 0
	if total > 0 {
		totalPages = int(math.Ceil(float64(total) / float64(limit)))
	}
	return &PaginatedQuotes{
		Quotes:     list,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// UpdateQuoteStatus transitions quote state; sets replied_at when transitioning to REPLIED.
func (r *Repository) UpdateQuoteStatus(ctx context.Context, id uuid.UUID, status, adminReply string) (*uuid.UUID, string, error) {
	query := `
		UPDATE quote_requests
		SET status = $2::varchar,
		    admin_reply = CASE WHEN $2::varchar = 'REPLIED' THEN COALESCE(NULLIF($3::text, ''), admin_reply) ELSE admin_reply END,
		    replied_at = CASE WHEN $2::varchar = 'REPLIED' AND NULLIF($3::text, '') IS NOT NULL THEN NOW() ELSE replied_at END,
		    updated_at = NOW()
		WHERE id = $1
		RETURNING user_id, code
	`
	var userID *uuid.UUID
	var code string
	err := r.pool.QueryRow(ctx, query, id, status, adminReply).Scan(&userID, &code)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", ErrQuoteNotFound
	}
	if err != nil {
		return nil, "", fmt.Errorf("update quote status: %w", err)
	}
	return userID, code, nil
}
