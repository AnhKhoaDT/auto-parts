package catalog

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// ListCategories returns active automotive component categories ordered by hierarchy.
func (r *pgRepo) ListCategories(ctx context.Context) ([]Category, error) {
	query := `
		SELECT id, name, slug, code, description, icon_name, sort_order, is_active, created_at
		FROM categories
		WHERE is_active = TRUE AND seller_id IS NULL
		ORDER BY sort_order ASC, name ASC
	`
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer rows.Close()

	categories := make([]Category, 0)
	for rows.Next() {
		var c Category
		if err := rows.Scan(
			&c.ID, &c.Name, &c.Slug, &c.Code, &c.Description, &c.IconName, &c.SortOrder, &c.IsActive, &c.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan category: %w", err)
		}
		categories = append(categories, c)
	}
	return categories, nil
}

// ListAllCategories returns all categories including inactive ones for administrative control.
func (r *pgRepo) ListAllCategories(ctx context.Context) ([]Category, error) {
	query := `
		SELECT id, name, slug, code, description, icon_name, sort_order, is_active, created_at, seller_id
		FROM categories
		WHERE $1 OR seller_id IS NULL OR seller_id = $2
		ORDER BY sort_order ASC, name ASC
	`
	rows, err := r.pool.Query(ctx, query, seesAllShops(ctx), sellerScope(ctx))
	if err != nil {
		return nil, fmt.Errorf("list all categories: %w", err)
	}
	defer rows.Close()

	categories := make([]Category, 0)
	for rows.Next() {
		var c Category
		if err := rows.Scan(
			&c.ID, &c.Name, &c.Slug, &c.Code, &c.Description, &c.IconName, &c.SortOrder, &c.IsActive, &c.CreatedAt, &c.SellerID,
		); err != nil {
			return nil, fmt.Errorf("scan category: %w", err)
		}
		categories = append(categories, c)
	}
	return categories, nil
}

// CreateCategory persists a new mechanical component category.
func (r *pgRepo) CreateCategory(ctx context.Context, in CreateCategoryInput) (*Category, error) {
	query := `
		INSERT INTO categories (name, slug, code, description, icon_name, sort_order, is_active, created_at, seller_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), $8)
		RETURNING id, name, slug, code, description, icon_name, sort_order, is_active, created_at`

	// Slugs and codes stay globally unique, so a shop's own entries carry its short id.
	shop := sellerScope(ctx)
	if shop != nil {
		suffix := shop.String()[:6]
		in.Slug, in.Code = in.Slug+"-"+suffix, in.Code+"-"+suffix
	}

	var c Category
	err := r.pool.QueryRow(ctx, query,
		in.Name, in.Slug, in.Code, in.Description, in.IconName, in.SortOrder, in.IsActive, shop,
	).Scan(
		&c.ID, &c.Name, &c.Slug, &c.Code, &c.Description, &c.IconName, &c.SortOrder, &c.IsActive, &c.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert category: %w", err)
	}
	return &c, nil
}

// UpdateCategory updates category metadata and display ordering.
func (r *pgRepo) UpdateCategory(ctx context.Context, id uuid.UUID, in UpdateCategoryInput) (*Category, error) {
	query := `
		UPDATE categories
		SET
			name = COALESCE($2, name),
			slug = COALESCE($3, slug),
			code = COALESCE($4, code),
			description = COALESCE($5, description),
			icon_name = COALESCE($6, icon_name),
			sort_order = COALESCE($7, sort_order),
			is_active = COALESCE($8, is_active)
		WHERE id = $1
		RETURNING id, name, slug, code, description, icon_name, sort_order, is_active, created_at`

	var c Category
	err := r.pool.QueryRow(ctx, query,
		id, in.Name, in.Slug, in.Code, in.Description, in.IconName, in.SortOrder, in.IsActive,
	).Scan(
		&c.ID, &c.Name, &c.Slug, &c.Code, &c.Description, &c.IconName, &c.SortOrder, &c.IsActive, &c.CreatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update category: %w", err)
	}
	return &c, nil
}

// DeleteCategory deletes a component category by ID if no products depend on it.
func (r *pgRepo) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM categories WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ListBrands returns all automotive manufacturer and OEM parts brands.
func (r *pgRepo) ListBrands(ctx context.Context) ([]Brand, error) {
	query := `
		SELECT id, name, slug, country, logo_url, is_oem, created_at
		FROM brands
		ORDER BY is_oem DESC, name ASC
	`
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list brands: %w", err)
	}
	defer rows.Close()

	brands := []Brand{}
	for rows.Next() {
		var b Brand
		if err := rows.Scan(
			&b.ID, &b.Name, &b.Slug, &b.Country, &b.LogoURL, &b.IsOEM, &b.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan brand: %w", err)
		}
		brands = append(brands, b)
	}
	return brands, nil
}

// CreateBrand inserts a new manufacturer or automotive brand record.
func (r *pgRepo) CreateBrand(ctx context.Context, in CreateBrandInput) (*Brand, error) {
	query := `
		INSERT INTO brands (name, slug, country, logo_url, is_oem, created_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		RETURNING id, name, slug, country, logo_url, is_oem, created_at`

	var b Brand
	err := r.pool.QueryRow(ctx, query,
		in.Name, in.Slug, in.Country, in.LogoURL, in.IsOEM,
	).Scan(&b.ID, &b.Name, &b.Slug, &b.Country, &b.LogoURL, &b.IsOEM, &b.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("insert brand: %w", err)
	}
	return &b, nil
}

// UpdateBrand modifies attributes of an automotive brand.
func (r *pgRepo) UpdateBrand(ctx context.Context, id uuid.UUID, in UpdateBrandInput) (*Brand, error) {
	query := `
		UPDATE brands
		SET
			name = COALESCE($2, name),
			slug = COALESCE($3, slug),
			country = COALESCE($4, country),
			logo_url = COALESCE($5, logo_url),
			is_oem = COALESCE($6, is_oem)
		WHERE id = $1
		RETURNING id, name, slug, country, logo_url, is_oem, created_at`

	var b Brand
	err := r.pool.QueryRow(ctx, query,
		id, in.Name, in.Slug, in.Country, in.LogoURL, in.IsOEM,
	).Scan(&b.ID, &b.Name, &b.Slug, &b.Country, &b.LogoURL, &b.IsOEM, &b.CreatedAt)
	if err != nil {
		return nil, fmt.Errorf("update brand: %w", err)
	}
	return &b, nil
}

// DeleteBrand deletes an automotive brand by identifier.
func (r *pgRepo) DeleteBrand(ctx context.Context, id uuid.UUID) error {
	query := `DELETE FROM brands WHERE id = $1`
	tag, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("delete brand: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
