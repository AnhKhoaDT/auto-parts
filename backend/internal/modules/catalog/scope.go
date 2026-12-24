package catalog

import (
	"context"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// sellerScope is the shop a Seller Center request is limited to, nil for everyone else.
func sellerScope(ctx context.Context) *uuid.UUID {
	id, err := authz.GetSellerID(ctx)
	if err != nil {
		return nil
	}
	return &id
}

// seesAllShops is true only for the admin portal; the storefront gets shared entries alone.
func seesAllShops(ctx context.Context) bool {
	actor, err := authz.GetActor(ctx)
	return err == nil && strings.EqualFold(actor.Role, "ADMIN") && sellerScope(ctx) == nil
}

// isPublic marks requests whose catalog reads are safe to share through the cache.
func isPublic(ctx context.Context) bool {
	_, err := authz.GetActor(ctx)
	return err != nil
}

// canManage allows an admin, or a shop working inside its own scope.
func canManage(r *http.Request, role string) bool {
	return role == "ADMIN" || sellerScope(r.Context()) != nil
}

// ownedBy rejects a Seller Center write on a row that belongs to another shop or to the platform.
func (h *Handler) ownedBy(kind, param string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			id, err := uuid.Parse(chi.URLParam(r, param))
			if err != nil {
				httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid id")
				return
			}
			shop := sellerScope(r.Context())
			if shop == nil || !h.service.Owns(r.Context(), kind, id, *shop) {
				httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Not found")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RegisterSellerRoutes mounts the admin catalog screens again, limited to the signed-in shop.
func (h *Handler) RegisterSellerRoutes(r chi.Router) {
	r.Get("/brands", h.AdminListBrands)

	r.Get("/categories", h.AdminListCategories)
	r.Post("/categories", h.AdminCreateCategory)
	r.With(h.ownedBy("category", "id")).Put("/categories/{id}", h.AdminUpdateCategory)
	r.With(h.ownedBy("category", "id")).Delete("/categories/{id}", h.AdminDeleteCategory)

	r.Get("/vehicles", h.AdminListVehicles)
	r.Post("/vehicles", h.AdminCreateVehicle)
	r.With(h.ownedBy("vehicle", "id")).Put("/vehicles/{id}", h.AdminUpdateVehicle)
	r.With(h.ownedBy("vehicle", "id")).Delete("/vehicles/{id}", h.AdminDeleteVehicle)

	r.Get("/products", h.AdminListProducts)
	r.Post("/products", h.AdminCreateProduct)
	r.Post("/products/import", h.AdminImportProducts)
	r.Group(func(own chi.Router) {
		own.Use(h.ownedBy("product", "id"))
		own.Put("/products/{id}", h.AdminUpdateProduct)
		own.Patch("/products/{id}/stock", h.AdminAdjustProductStock)
		own.Delete("/products/{id}", h.AdminDeleteProduct)
		own.Get("/products/{id}/tiers", h.AdminListProductTiers)
		own.Post("/products/{id}/tiers", h.AdminCreateProductTier)
		own.Post("/products/{id}/compatibilities", h.AdminUpsertCompatibility)
		own.Delete("/products/{id}/compatibilities/{vehicleId}", h.AdminDeleteCompatibility)
	})
	r.With(h.ownedBy("tier", "tierId")).Put("/tiers/{tierId}", h.AdminUpdateProductTier)
	r.With(h.ownedBy("tier", "tierId")).Delete("/tiers/{tierId}", h.AdminDeleteProductTier)

	r.Get("/fitment", h.AdminListFitment)
}

var ownershipQueries = map[string]string{
	"product":  `SELECT EXISTS(SELECT 1 FROM products WHERE id = $1 AND seller_id = $2)`,
	"tier":     `SELECT EXISTS(SELECT 1 FROM product_tiers t JOIN products p ON p.id = t.product_id WHERE t.id = $1 AND p.seller_id = $2)`,
	"category": `SELECT EXISTS(SELECT 1 FROM categories WHERE id = $1 AND seller_id = $2)`,
	"vehicle":  `SELECT EXISTS(SELECT 1 FROM vehicles WHERE id = $1 AND seller_id = $2)`,
}

// usable reports whether a shop may attach this shared-or-own category or vehicle to its product.
var usableQueries = map[string]string{
	"category": `SELECT EXISTS(SELECT 1 FROM categories WHERE id = $1 AND (seller_id IS NULL OR seller_id = $2))`,
	"vehicle":  `SELECT EXISTS(SELECT 1 FROM vehicles WHERE id = $1 AND (seller_id IS NULL OR seller_id = $2))`,
}

func (r *pgRepo) exists(ctx context.Context, query string, id, shop uuid.UUID) bool {
	var ok bool
	return r.pool.QueryRow(ctx, query, id, shop).Scan(&ok) == nil && ok
}

// Owns reports whether the row of this kind belongs to the shop.
func (s *service) Owns(ctx context.Context, kind string, id, shop uuid.UUID) bool {
	repo, ok := s.repo.(*pgRepo)
	return ok && repo.exists(ctx, ownershipQueries[kind], id, shop)
}

// mayUse guards cross-shop references; admin and storefront requests are not restricted.
func (s *service) mayUse(ctx context.Context, kind string, id uuid.UUID) bool {
	shop := sellerScope(ctx)
	if shop == nil {
		return true
	}
	repo, ok := s.repo.(*pgRepo)
	return ok && repo.exists(ctx, usableQueries[kind], id, *shop)
}
