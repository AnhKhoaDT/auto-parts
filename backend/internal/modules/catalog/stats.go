package catalog

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// attachStats fills sold and rating numbers for a page of products in one query.
func (r *pgRepo) attachStats(ctx context.Context, products []*Product) error {
	byID := make(map[uuid.UUID][]*Product, len(products))
	ids := make([]uuid.UUID, 0, len(products))
	for _, p := range products {
		byID[p.ID] = append(byID[p.ID], p)
		ids = append(ids, p.ID)
	}
	rows, err := r.pool.Query(ctx, `SELECT product_id, sold_count, rating_count, rating_avg FROM product_stats WHERE product_id = ANY($1)`, ids)
	if err != nil {
		return fmt.Errorf("load product stats: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var (
			id          uuid.UUID
			sold, count int
			average     float64
		)
		if err := rows.Scan(&id, &sold, &count, &average); err != nil {
			return fmt.Errorf("scan product stats: %w", err)
		}
		for _, p := range byID[id] {
			p.SoldCount, p.RatingCount, p.RatingAvg = sold, count, average
		}
	}
	return rows.Err()
}

func pointers(products []Product) []*Product {
	out := make([]*Product, len(products))
	for i := range products {
		out[i] = &products[i]
	}
	return out
}
