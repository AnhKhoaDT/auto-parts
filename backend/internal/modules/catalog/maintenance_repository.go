package catalog

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// GetMilestones retrieves curated vehicle maintenance milestones matching make/model or falling back to general schedule.
func (r *pgRepo) GetMilestones(ctx context.Context, make, model string) ([]MaintenanceMilestone, error) {
	query := `
		SELECT id, make, model, interval_km, title, COALESCE(description, ''), items, recommended_parts, is_major, created_at, updated_at
		FROM maintenance_milestones
		WHERE (LOWER(make) = LOWER($1) AND (LOWER(model) = LOWER($2) OR model = 'ALL'))
		   OR (make = 'ALL' AND model = 'ALL')
		   OR ($1 = '' AND $2 = '')
		ORDER BY interval_km ASC, is_major ASC
	`
	rows, err := r.pool.Query(ctx, query, make, model)
	if err != nil {
		return nil, fmt.Errorf("query milestones: %w", err)
	}
	defer rows.Close()

	milestones := []MaintenanceMilestone{}
	for rows.Next() {
		var m MaintenanceMilestone
		var itemsRaw, partsRaw []byte
		if err := rows.Scan(
			&m.ID, &m.Make, &m.Model, &m.IntervalKM, &m.Title,
			&m.Description, &itemsRaw, &partsRaw, &m.IsMajor,
			&m.CreatedAt, &m.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan milestone: %w", err)
		}
		_ = json.Unmarshal(itemsRaw, &m.Items)
		m.Items = nonNil(m.Items)
		_ = json.Unmarshal(partsRaw, &m.RecommendedParts)
		milestones = append(milestones, m)
	}
	return milestones, nil
}

// CreateMilestone allows administrators to register custom periodic milestones for specific car lines.
func (r *pgRepo) CreateMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error) {
	in.Items = nonNil(in.Items)
	itemsJSON, _ := json.Marshal(in.Items)
	partsJSON, _ := json.Marshal(in.RecommendedParts)

	query := `
		INSERT INTO maintenance_milestones (make, model, interval_km, title, description, items, recommended_parts, is_major)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at, updated_at
	`
	var m = in
	err := r.pool.QueryRow(ctx, query,
		in.Make, in.Model, in.IntervalKM, in.Title, in.Description, itemsJSON, partsJSON, in.IsMajor,
	).Scan(&m.ID, &m.CreatedAt, &m.UpdatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert milestone: %w", err)
	}
	return &m, nil
}

// UpdateMilestone replaces one curated milestone.
func (r *pgRepo) UpdateMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error) {
	in.Items = nonNil(in.Items)
	itemsJSON, err := json.Marshal(in.Items)
	if err != nil {
		return nil, fmt.Errorf("encode items: %w", err)
	}
	partsJSON, err := json.Marshal(in.RecommendedParts)
	if err != nil {
		return nil, fmt.Errorf("encode parts: %w", err)
	}
	m := in
	err = r.pool.QueryRow(ctx, `
		UPDATE maintenance_milestones SET make = $2, model = $3, interval_km = $4, title = $5, description = $6,
			items = $7, recommended_parts = $8, is_major = $9, updated_at = NOW()
		WHERE id = $1 RETURNING created_at, updated_at`,
		in.ID, in.Make, in.Model, in.IntervalKM, in.Title, in.Description, itemsJSON, partsJSON, in.IsMajor,
	).Scan(&m.CreatedAt, &m.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("update milestone: %w", err)
	}
	return &m, nil
}

// DeleteMilestone removes one curated milestone.
func (r *pgRepo) DeleteMilestone(ctx context.Context, id uuid.UUID) error {
	res, err := r.pool.Exec(ctx, `DELETE FROM maintenance_milestones WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete milestone: %w", err)
	}
	if res.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// GetServiceLogs returns historical maintenance entries recorded by a user for a specific vehicle.
func (r *pgRepo) GetServiceLogs(ctx context.Context, userID uuid.UUID, vehicleID string) ([]VehicleServiceLog, error) {
	query := `
		SELECT id, user_id, user_vehicle_id, service_date::text, mileage, title, service_items, COALESCE(garage_name, ''), cost, COALESCE(notes, ''), created_at
		FROM vehicle_service_logs
		WHERE user_id = $1 AND ($2 = '' OR user_vehicle_id = $2)
		ORDER BY mileage DESC, service_date DESC
	`
	rows, err := r.pool.Query(ctx, query, userID, vehicleID)
	if err != nil {
		return nil, fmt.Errorf("query service logs: %w", err)
	}
	defer rows.Close()

	logs := []VehicleServiceLog{}
	for rows.Next() {
		var l VehicleServiceLog
		var itemsRaw []byte
		if err := rows.Scan(
			&l.ID, &l.UserID, &l.UserVehicleID, &l.ServiceDate, &l.Mileage,
			&l.Title, &itemsRaw, &l.GarageName, &l.Cost, &l.Notes, &l.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan service log: %w", err)
		}
		_ = json.Unmarshal(itemsRaw, &l.ServiceItems)
		logs = append(logs, l)
	}
	return logs, nil
}

// CreateServiceLog persists a maintenance check or repair record performed on a customer's vehicle.
func (r *pgRepo) CreateServiceLog(ctx context.Context, userID uuid.UUID, in CreateServiceLogInput) (*VehicleServiceLog, error) {
	itemsJSON, _ := json.Marshal(in.ServiceItems)
	query := `
		INSERT INTO vehicle_service_logs (user_id, user_vehicle_id, service_date, mileage, title, service_items, garage_name, cost, notes)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, created_at
	`
	var logID uuid.UUID
	var createdAt time.Time
	err := r.pool.QueryRow(ctx, query,
		userID, in.UserVehicleID, in.ServiceDate, in.Mileage, in.Title, itemsJSON, in.GarageName, in.Cost, in.Notes,
	).Scan(&logID, &createdAt)
	if err != nil {
		return nil, fmt.Errorf("insert service log: %w", err)
	}

	return &VehicleServiceLog{
		ID:            logID,
		UserID:        userID,
		UserVehicleID: in.UserVehicleID,
		ServiceDate:   in.ServiceDate,
		Mileage:       in.Mileage,
		Title:         in.Title,
		ServiceItems:  in.ServiceItems,
		GarageName:    in.GarageName,
		Cost:          in.Cost,
		Notes:         in.Notes,
		CreatedAt:     createdAt,
	}, nil
}

// DeleteServiceLog removes a service log owned by the requesting authenticated user.
func (r *pgRepo) DeleteServiceLog(ctx context.Context, userID uuid.UUID, logID uuid.UUID) error {
	query := `DELETE FROM vehicle_service_logs WHERE id = $1 AND user_id = $2`
	res, err := r.pool.Exec(ctx, query, logID, userID)
	if err != nil {
		return fmt.Errorf("delete service log: %w", err)
	}
	if res.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// nonNil stores and returns [] instead of null, which the service book cannot render.
func nonNil(items []string) []string {
	if items == nil {
		return []string{}
	}
	return items
}
