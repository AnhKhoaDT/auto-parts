package b2b

import (
	"context"
	"fmt"
	"sync"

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

// ListGarages returns registered partner garages filtered by status, province, search, and pagination.
func (r *Repository) ListGarages(ctx context.Context, status, province, search string, page, limit int) ([]Garage, int, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	offset := (page - 1) * limit

	var (
		total             int
		list              = make([]Garage, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM b2b_garages
			WHERE ($1 = '' OR status = $1)
			  AND ($2 = '' OR province = $2)
			  AND ($3 = '' OR code ILIKE '%' || $3 || '%' OR name ILIKE '%' || $3 || '%' OR manager_name ILIKE '%' || $3 || '%' OR phone ILIKE '%' || $3 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, status, province, search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count b2b garages: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		query := `
			SELECT id, code, name, manager_name, phone, address, province, tier,
			       discount_percent, credit_limit, current_debt, status, created_at, updated_at
			FROM b2b_garages
			WHERE ($1 = '' OR status = $1)
			  AND ($2 = '' OR province = $2)
			  AND ($3 = '' OR code ILIKE '%' || $3 || '%' OR name ILIKE '%' || $3 || '%' OR manager_name ILIKE '%' || $3 || '%' OR phone ILIKE '%' || $3 || '%')
			ORDER BY created_at DESC
			LIMIT $4 OFFSET $5
		`
		rows, err := r.pool.Query(ctx, query, status, province, search, limit, offset)
		if err != nil {
			listErr = fmt.Errorf("list b2b garages: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var g Garage
			if err := rows.Scan(
				&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Province, &g.Tier,
				&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
			); err != nil {
				listErr = fmt.Errorf("scan b2b garage: %w", err)
				return
			}
			list = append(list, g)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, 0, countErr
	}
	if listErr != nil {
		return nil, 0, listErr
	}
	return list, total, nil
}

// GetMetrics computes aggregated credit lines, distinct provinces, and paginated partner list concurrently.
func (r *Repository) GetMetrics(ctx context.Context, status, province, search string, page, limit int) (*B2BMetrics, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	var (
		totalAll, active        int
		totalCredit, totalDebt  int64
		provinces               = make([]string, 0)
		garages                 []Garage
		filteredTotal           int
		metricsErr, garagesErr  error
		wg                      sync.WaitGroup
	)
	wg.Add(3)

	go func() {
		defer wg.Done()
		query := `
			SELECT 
				COUNT(*) AS total,
				COALESCE(SUM(credit_limit), 0) AS total_credit,
				COALESCE(SUM(current_debt), 0) AS total_debt,
				COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_count
			FROM b2b_garages
		`
		if err := r.pool.QueryRow(ctx, query).Scan(&totalAll, &totalCredit, &totalDebt, &active); err != nil {
			metricsErr = fmt.Errorf("query b2b metrics: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		if pRows, err := r.pool.Query(ctx, `SELECT DISTINCT province FROM b2b_garages WHERE province != '' ORDER BY province ASC`); err == nil {
			defer pRows.Close()
			for pRows.Next() {
				var p string
				if err := pRows.Scan(&p); err == nil {
					provinces = append(provinces, p)
				}
			}
		}
	}()

	go func() {
		defer wg.Done()
		garages, filteredTotal, garagesErr = r.ListGarages(ctx, status, province, search, page, limit)
	}()

	wg.Wait()
	if metricsErr != nil {
		return nil, metricsErr
	}
	if garagesErr != nil {
		return nil, garagesErr
	}

	totalPages := (filteredTotal + limit - 1) / limit
	if totalPages < 1 {
		totalPages = 1
	}

	return &B2BMetrics{
		TotalGarages:     totalAll,
		TotalCreditLimit: totalCredit,
		TotalCurrentDebt: totalDebt,
		ActiveGarages:    active,
		Garages:          garages,
		Provinces:        provinces,
		Total:            filteredTotal,
		Page:             page,
		Limit:            limit,
		TotalPages:       totalPages,
	}, nil
}

// GetGarageDetail retrieves full garage profile and its recent orders.
func (r *Repository) GetGarageDetail(ctx context.Context, id uuid.UUID) (*GarageDetail, error) {
	query := `
		SELECT id, code, name, manager_name, phone, address, province, tier,
		       discount_percent, credit_limit, current_debt, status, created_at, updated_at
		FROM b2b_garages
		WHERE id = $1
	`
	var g Garage
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Province, &g.Tier,
		&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("get garage detail: %w", err)
	}

	ordersQuery := `
		SELECT order_code, total_amount, payment_method, status, vin_note, created_at
		FROM orders
		WHERE phone = $1 OR customer_name ILIKE '%' || $2 || '%'
		ORDER BY created_at DESC
		LIMIT 20
	`
	recentOrders := make([]GarageOrderSummary, 0)
	if rows, err := r.pool.Query(ctx, ordersQuery, g.Phone, g.Name); err == nil {
		defer rows.Close()
		for rows.Next() {
			var ord GarageOrderSummary
			if err := rows.Scan(&ord.OrderCode, &ord.TotalAmount, &ord.PaymentMethod, &ord.Status, &ord.VINNote, &ord.CreatedAt); err == nil {
				recentOrders = append(recentOrders, ord)
			}
		}
	}

	return &GarageDetail{
		Garage:       g,
		RecentOrders: recentOrders,
	}, nil
}

// CreateGarage inserts a new partner garage record.
func (r *Repository) CreateGarage(ctx context.Context, in CreateGarageInput) (*Garage, error) {
	if in.Province == "" {
		in.Province = "TP. Hồ Chí Minh"
	}
	query := `
		INSERT INTO b2b_garages (
			code, name, manager_name, phone, address, province, tier, discount_percent, credit_limit
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, code, name, manager_name, phone, address, province, tier,
		          discount_percent, credit_limit, current_debt, status, created_at, updated_at
	`
	var g Garage
	err := r.pool.QueryRow(ctx, query,
		in.Code, in.Name, in.ManagerName, in.Phone, in.Address, in.Province, in.Tier, in.DiscountPercent, in.CreditLimit,
	).Scan(
		&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Province, &g.Tier,
		&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert b2b garage: %w", err)
	}
	return &g, nil
}

// UpdateGarage updates partner garage profile, credit limit, debt, or tier.
func (r *Repository) UpdateGarage(ctx context.Context, id uuid.UUID, in UpdateGarageInput) (*Garage, error) {
	query := `
		UPDATE b2b_garages SET
			name = COALESCE($2, name),
			manager_name = COALESCE($3, manager_name),
			phone = COALESCE($4, phone),
			address = COALESCE($5, address),
			province = COALESCE($6, province),
			tier = COALESCE($7, tier),
			discount_percent = COALESCE($8, discount_percent),
			credit_limit = COALESCE($9, credit_limit),
			current_debt = COALESCE($10, current_debt),
			status = COALESCE($11, status),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, code, name, manager_name, phone, address, province, tier,
		          discount_percent, credit_limit, current_debt, status, created_at, updated_at
	`
	var g Garage
	err := r.pool.QueryRow(ctx, query,
		id, in.Name, in.ManagerName, in.Phone, in.Address, in.Province, in.Tier,
		in.DiscountPercent, in.CreditLimit, in.CurrentDebt, in.Status,
	).Scan(
		&g.ID, &g.Code, &g.Name, &g.ManagerName, &g.Phone, &g.Address, &g.Province, &g.Tier,
		&g.DiscountPercent, &g.CreditLimit, &g.CurrentDebt, &g.Status, &g.CreatedAt, &g.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update b2b garage: %w", err)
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
