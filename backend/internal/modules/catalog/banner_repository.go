package catalog

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// ListActiveBanners returns active banners sorted by priority for customer display.
func (r *pgRepo) ListActiveBanners(ctx context.Context) ([]MarketingBanner, error) {
	query := `
		SELECT id, badge, title, subtitle, link_url, image_url, gradient_style, is_active, display_order, created_at, updated_at
		FROM marketing_banners
		WHERE is_active = TRUE
		ORDER BY display_order ASC, created_at DESC`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("query active banners: %w", err)
	}
	defer rows.Close()

	banners := make([]MarketingBanner, 0)
	for rows.Next() {
		var b MarketingBanner
		if err := rows.Scan(
			&b.ID, &b.Badge, &b.Title, &b.Subtitle, &b.LinkURL,
			&b.ImageURL, &b.GradientStyle, &b.IsActive, &b.DisplayOrder,
			&b.CreatedAt, &b.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan banner row: %w", err)
		}
		banners = append(banners, b)
	}
	return banners, nil
}

// ListAllBanners returns all banners for administrative management.
func (r *pgRepo) ListAllBanners(ctx context.Context) ([]MarketingBanner, error) {
	query := `
		SELECT id, badge, title, subtitle, link_url, image_url, gradient_style, is_active, display_order, created_at, updated_at
		FROM marketing_banners
		ORDER BY display_order ASC, created_at DESC`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("query all banners: %w", err)
	}
	defer rows.Close()

	banners := make([]MarketingBanner, 0)
	for rows.Next() {
		var b MarketingBanner
		if err := rows.Scan(
			&b.ID, &b.Badge, &b.Title, &b.Subtitle, &b.LinkURL,
			&b.ImageURL, &b.GradientStyle, &b.IsActive, &b.DisplayOrder,
			&b.CreatedAt, &b.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan banner row: %w", err)
		}
		banners = append(banners, b)
	}
	return banners, nil
}

// CreateBanner saves a new promotional banner record.
func (r *pgRepo) CreateBanner(ctx context.Context, in CreateBannerInput) (*MarketingBanner, error) {
	query := `
		INSERT INTO marketing_banners (badge, title, subtitle, link_url, image_url, gradient_style, is_active, display_order, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
		RETURNING id, badge, title, subtitle, link_url, image_url, gradient_style, is_active, display_order, created_at, updated_at`

	var b MarketingBanner
	err := r.pool.QueryRow(ctx, query,
		in.Badge, in.Title, in.Subtitle, in.LinkURL, in.ImageURL, in.GradientStyle, in.IsActive, in.DisplayOrder,
	).Scan(
		&b.ID, &b.Badge, &b.Title, &b.Subtitle, &b.LinkURL,
		&b.ImageURL, &b.GradientStyle, &b.IsActive, &b.DisplayOrder,
		&b.CreatedAt, &b.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert banner: %w", err)
	}
	return &b, nil
}

// UpdateBanner applies partial updates to an existing promotional banner.
func (r *pgRepo) UpdateBanner(ctx context.Context, id uuid.UUID, in UpdateBannerInput) (*MarketingBanner, error) {
	query := `
		UPDATE marketing_banners
		SET
			badge = COALESCE($2, badge),
			title = COALESCE($3, title),
			subtitle = COALESCE($4, subtitle),
			link_url = COALESCE($5, link_url),
			image_url = COALESCE($6, image_url),
			gradient_style = COALESCE($7, gradient_style),
			is_active = COALESCE($8, is_active),
			display_order = COALESCE($9, display_order),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, badge, title, subtitle, link_url, image_url, gradient_style, is_active, display_order, created_at, updated_at`

	var b MarketingBanner
	err := r.pool.QueryRow(ctx, query,
		id, in.Badge, in.Title, in.Subtitle, in.LinkURL,
		in.ImageURL, in.GradientStyle, in.IsActive, in.DisplayOrder,
	).Scan(
		&b.ID, &b.Badge, &b.Title, &b.Subtitle, &b.LinkURL,
		&b.ImageURL, &b.GradientStyle, &b.IsActive, &b.DisplayOrder,
		&b.CreatedAt, &b.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update banner: %w", err)
	}
	return &b, nil
}

// DeleteBanner removes a promotional banner by identifier.
func (r *pgRepo) DeleteBanner(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM marketing_banners WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete banner: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("banner %s not found", id)
	}
	return nil
}
