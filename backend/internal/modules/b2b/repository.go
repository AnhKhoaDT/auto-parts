package b2b

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository defines data access operations for B2B partner management.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a repository instance with pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// ListGarages returns all registered partner garages optionally filtered by status.
func (r *Repository) ListGarages(ctx context.Context, status string) ([]Garage, error) {
	query := `
		SELECT id, code, name, manager_name, phone, address, tier,
		       discount_percent, credit_limit, current_debt, status, created_at, updated_at
		FROM b2b_garages
		WHERE ($1 = '' OR status = $1)
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, status)
	if err != nil {
		return nil, fmt.Errorf("list b2b garages: %w", err)
	}
	defer rows.Close()

	var list []Garage
	for rows.Next() {
		var g Garage
		if err := rows.Scan(
			&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Tier,
			&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan b2b garage: %w", err)
		}
		list = append(list, g)
	}
	if list == nil {
		list = []Garage{}
	}
	return list, nil
}

// GetMetrics computes aggregated credit lines and partner counts.
func (r *Repository) GetMetrics(ctx context.Context) (*B2BMetrics, error) {
	query := `
		SELECT 
			COUNT(*) AS total,
			COALESCE(SUM(credit_limit), 0) AS total_credit,
			COALESCE(SUM(current_debt), 0) AS total_debt,
			COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_count
		FROM b2b_garages
	`
	var total, active int
	var totalCredit, totalDebt int64
	err := r.pool.QueryRow(ctx, query).Scan(&total, &totalCredit, &totalDebt, &active)
	if err != nil {
		return nil, fmt.Errorf("query b2b metrics: %w", err)
	}

	garages, err := r.ListGarages(ctx, "")
	if err != nil {
		garages = []Garage{}
	}

	return &B2BMetrics{
		TotalGarages:     total,
		TotalCreditLimit: totalCredit,
		TotalCurrentDebt: totalDebt,
		ActiveGarages:    active,
		Garages:          garages,
	}, nil
}

// CreateGarage inserts a new partner garage record.
func (r *Repository) CreateGarage(ctx context.Context, in CreateGarageInput) (*Garage, error) {
	query := `
		INSERT INTO b2b_garages (
			code, name, manager_name, phone, address, tier, discount_percent, credit_limit
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, code, name, manager_name, phone, address, tier,
		          discount_percent, credit_limit, current_debt, status, created_at, updated_at
	`
	var g Garage
	err := r.pool.QueryRow(ctx, query,
		in.Code, in.Name, in.ManagerName, in.Phone, in.Address, in.Tier, in.DiscountPercent, in.CreditLimit,
	).Scan(
		&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Tier,
		&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert b2b garage: %w", err)
	}
	return &g, nil
}

// UpdateGarageStatus updates partnership standing.
func (r *Repository) UpdateGarageStatus(ctx context.Context, id uuid.UUID, status string) error {
	query := `UPDATE b2b_garages SET status = $1, updated_at = NOW() WHERE id = $2`
	tag, err := r.pool.Exec(ctx, query, status, id)
	if err != nil {
		return fmt.Errorf("update garage status: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("garage not found")
	}
	return nil
}
