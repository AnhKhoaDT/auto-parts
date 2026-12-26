package aisearch

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository performs read-only catalog exports and authoritative DB product lookups.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs an aisearch Repository.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// LoadCatalogDTOs returns safe public product DTOs (strictly excluding wholesale_price and debt).
func (r *Repository) LoadCatalogDTOs(ctx context.Context) ([]CatalogItemDTO, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.name, p.oem_number, p.grade, p.retail_price, p.stock_quantity
		FROM products p
		JOIN sellers s ON s.id = p.seller_id
		WHERE p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
		ORDER BY p.updated_at DESC
		LIMIT 300
	`)
	if err != nil {
		return nil, fmt.Errorf("load catalog dtos: %w", err)
	}
	defer rows.Close()

	items := make([]CatalogItemDTO, 0)
	index := make(map[uuid.UUID]int)
	for rows.Next() {
		var it CatalogItemDTO
		if err := rows.Scan(&it.ID, &it.Name, &it.OEMNumber, &it.Grade, &it.RetailPrice, &it.AvailableStock); err != nil {
			return nil, fmt.Errorf("scan catalog dto: %w", err)
		}
		index[it.ID] = len(items)
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate catalog dtos: %w", err)
	}

	cRows, err := r.pool.Query(ctx, `
		SELECT c.product_id, v.make, v.model, v.year_from, v.year_to,
			COALESCE(c.position, 'FULL_VEHICLE'), COALESCE(c.confidence, 'unknown')
		FROM product_vehicle_compatibilities c
		JOIN vehicles v ON v.id = c.vehicle_id
	`)
	if err != nil {
		return nil, fmt.Errorf("load catalog compatibilities: %w", err)
	}
	defer cRows.Close()
	for cRows.Next() {
		var pid uuid.UUID
		var cd CompatDTO
		if err := cRows.Scan(&pid, &cd.Make, &cd.Model, &cd.YearFrom, &cd.YearTo, &cd.Position, &cd.Confidence); err == nil {
			if idx, ok := index[pid]; ok {
				items[idx].CompatList = append(items[idx].CompatList, cd)
			}
		}
	}
	if err := cRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate catalog compatibilities: %w", err)
	}
	return items, nil
}

// GetProductsByIDs fetches fresh authoritative pricing, stock, seller, and confidence from PostgreSQL.
func (r *Repository) GetProductsByIDs(ctx context.Context, ids []uuid.UUID) ([]ResultProduct, error) {
	if len(ids) == 0 {
		return []ResultProduct{}, nil
	}
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.name, p.slug, p.oem_number, p.grade, p.retail_price, p.stock_quantity,
			COALESCE(p.image_url, ''), s.id, s.shop_name, s.slug,
			COALESCE(
				(SELECT CASE
					WHEN BOOL_OR(c.confidence = 'verified') THEN 'verified'
					WHEN BOOL_OR(c.confidence = 'seller_declared') THEN 'seller_declared'
					ELSE 'unknown'
				END FROM product_vehicle_compatibilities c WHERE c.product_id = p.id),
				'unknown'
			) AS confidence
		FROM products p
		JOIN sellers s ON s.id = p.seller_id
		WHERE p.id = ANY($1) AND p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned)
	`, ids)
	if err != nil {
		return nil, fmt.Errorf("get products by ids: %w", err)
	}
	defer rows.Close()

	byID := make(map[uuid.UUID]ResultProduct, len(ids))
	for rows.Next() {
		var p ResultProduct
		if err := rows.Scan(
			&p.ID, &p.Name, &p.Slug, &p.OEMNumber, &p.Grade,
			&p.RetailPrice, &p.AvailableStock, &p.ImageURL,
			&p.SellerID, &p.SellerName, &p.SellerSlug, &p.Confidence,
		); err != nil {
			return nil, fmt.Errorf("scan result product: %w", err)
		}
		byID[p.ID] = p
	}
	out := make([]ResultProduct, 0, len(byID))
	for _, id := range ids {
		if p, ok := byID[id]; ok {
			out = append(out, p)
		}
	}
	return out, nil
}

// FallbackKeywordSearch runs fast accent-insensitive DB search when AI is unavailable or limited.
func (r *Repository) FallbackKeywordSearch(ctx context.Context, query string, limit int) ([]ResultProduct, error) {
	if limit <= 0 || limit > 20 {
		limit = 8
	}
	escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(strings.TrimSpace(query))
	pattern := "%" + escaped + "%"
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.name, p.slug, p.oem_number, p.grade, p.retail_price, p.stock_quantity,
			COALESCE(p.image_url, ''), s.id, s.shop_name, s.slug,
			COALESCE(
				(SELECT CASE
					WHEN BOOL_OR(c.confidence = 'verified') THEN 'verified'
					WHEN BOOL_OR(c.confidence = 'seller_declared') THEN 'seller_declared'
					ELSE 'unknown'
				END FROM product_vehicle_compatibilities c WHERE c.product_id = p.id),
				'unknown'
			) AS confidence
		FROM products p
		JOIN sellers s ON s.id = p.seller_id
		WHERE p.moderation_status = 'APPROVED' AND p.is_active = TRUE AND (s.approval_status = 'APPROVED' OR s.is_platform_owned) AND (
			unaccent(p.name) ILIKE unaccent($1) ESCAPE '\'
			OR p.oem_number ILIKE $1 ESCAPE '\'
			OR p.sku ILIKE $1 ESCAPE '\'
		)
		ORDER BY p.stock_quantity DESC, p.updated_at DESC
		LIMIT $2
	`, pattern, limit)
	if err != nil {
		return nil, fmt.Errorf("fallback search: %w", err)
	}
	defer rows.Close()

	out := make([]ResultProduct, 0)
	for rows.Next() {
		var p ResultProduct
		if err := rows.Scan(
			&p.ID, &p.Name, &p.Slug, &p.OEMNumber, &p.Grade,
			&p.RetailPrice, &p.AvailableStock, &p.ImageURL,
			&p.SellerID, &p.SellerName, &p.SellerSlug, &p.Confidence,
		); err != nil {
			return nil, fmt.Errorf("scan fallback product: %w", err)
		}
		out = append(out, p)
	}
	return out, nil
}

// LogSearch persists AI search telemetry.
func (r *Repository) LogSearch(ctx context.Context, entry SearchLog) error {
	ids := entry.SelectedProductIDs
	if ids == nil {
		ids = []uuid.UUID{}
	}
	idsJSON, err := json.Marshal(ids)
	if err != nil {
		return fmt.Errorf("marshal selected product ids: %w", err)
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO ai_search_logs (
			user_id, ip_hash, query, selected_product_ids, model,
			prompt_tokens, cached_tokens, output_tokens, cost_usd, latency_ms
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
	`, entry.UserID, entry.IPHash, entry.Query, idsJSON, entry.Model,
		entry.PromptTokens, entry.CachedTokens, entry.OutputTokens, entry.CostUSD, entry.LatencyMS)
	return err
}
