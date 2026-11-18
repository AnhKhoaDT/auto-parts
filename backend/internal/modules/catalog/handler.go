package catalog

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler processes HTTP requests for catalog search and customer garage.
type Handler struct {
	service Service
}

// NewHandler creates a catalog HTTP handler instance.
func NewHandler(service Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes mounts public catalog endpoints and protected garage routes.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	// Public catalog discovery
	r.Get("/categories", h.GetCategories)
	r.Get("/brands", h.GetBrands)
	r.Get("/vehicles", h.GetVehicles)
	r.Get("/products", h.GetProducts)
	r.Get("/products/slug/{slug}", h.GetProductBySlug)
	r.Get("/products/{id}", h.GetProduct)
	r.Get("/products/{id}/related", h.GetRelatedProducts)
	r.Get("/maintenance/milestones", h.GetMaintenanceMilestones)
	r.Get("/banners", h.GetBanners)
	r.Get("/settings", h.GetSiteSettings)
	r.Get("/home/overview", h.GetHomeOverview)

	// Authenticated garage management & vehicle service books
	r.Group(func(garage chi.Router) {
		garage.Use(authMiddleware)
		garage.Get("/garage/vehicles", h.GetUserVehicles)
		garage.Post("/garage/vehicles", h.AddUserVehicle)
		garage.Delete("/garage/vehicles/{id}", h.DeleteUserVehicle)
		garage.Patch("/garage/vehicles/{id}/default", h.MarkDefaultVehicle)

		// Maintenance service book endpoints
		garage.Get("/maintenance/logs", h.GetServiceLogs)
		garage.Post("/maintenance/logs", h.CreateServiceLog)
		garage.Delete("/maintenance/logs/{id}", h.DeleteServiceLog)
		garage.Post("/admin/maintenance/milestones", h.CreateMaintenanceMilestone)

		// Marketing banners admin endpoints
		garage.Get("/admin/banners", h.AdminListBanners)
		garage.Post("/admin/banners", h.AdminCreateBanner)
		garage.Put("/admin/banners/{id}", h.AdminUpdateBanner)
		garage.Delete("/admin/banners/{id}", h.AdminDeleteBanner)

		// Component categories admin endpoints
		garage.Get("/admin/categories", h.AdminListCategories)
		garage.Post("/admin/categories", h.AdminCreateCategory)
		garage.Put("/admin/categories/{id}", h.AdminUpdateCategory)
		garage.Delete("/admin/categories/{id}", h.AdminDeleteCategory)

		// Brands admin endpoints
		garage.Get("/admin/brands", h.AdminListBrands)
		garage.Post("/admin/brands", h.AdminCreateBrand)
		garage.Put("/admin/brands/{id}", h.AdminUpdateBrand)
		garage.Delete("/admin/brands/{id}", h.AdminDeleteBrand)

		// Vehicles admin endpoints
		garage.Get("/admin/vehicles", h.AdminListVehicles)
		garage.Post("/admin/vehicles", h.AdminCreateVehicle)
		garage.Put("/admin/vehicles/{id}", h.AdminUpdateVehicle)
		garage.Delete("/admin/vehicles/{id}", h.AdminDeleteVehicle)

		// CMS Site Settings admin endpoints
		garage.Get("/admin/settings", h.AdminGetSiteSettings)
		garage.Put("/admin/settings", h.AdminUpdateSiteSettings)
	})
}

// GetCategories returns automotive classification categories.
func (h *Handler) GetCategories(w http.ResponseWriter, r *http.Request) {
	categories, err := h.service.GetCategories(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve categories")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"categories": categories})
}

// GetBrands returns all registered parts and car manufacturers.
func (h *Handler) GetBrands(w http.ResponseWriter, r *http.Request) {
	brands, err := h.service.GetBrands(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve brands")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"brands": brands})
}

// GetVehicles returns vehicles list optionally filtered by make query param.
func (h *Handler) GetVehicles(w http.ResponseWriter, r *http.Request) {
	makeQuery := r.URL.Query().Get("make")
	vehicles, err := h.service.GetVehicles(r.Context(), makeQuery)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve vehicles")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"vehicles": vehicles})
}

// GetProducts handles spare parts search with compatibility and keyword filtering.
func (h *Handler) GetProducts(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	filter := ProductFilter{}

	if vIDStr := q.Get("vehicle_id"); vIDStr != "" {
		if parsed, err := uuid.Parse(vIDStr); err == nil {
			filter.VehicleID = &parsed
		}
	}
	if cat := q.Get("category"); cat != "" {
		filter.CategorySlug = &cat
	}
	if b := q.Get("brand"); b != "" {
		filter.BrandSlug = &b
	}
	if s := q.Get("search"); s != "" {
		filter.Search = &s
	}
	if limitStr := q.Get("limit"); limitStr != "" {
		if limit, err := strconv.Atoi(limitStr); err == nil {
			filter.Limit = limit
		}
	}
	if offsetStr := q.Get("offset"); offsetStr != "" {
		if offset, err := strconv.Atoi(offsetStr); err == nil {
			filter.Offset = offset
		}
	}

	products, err := h.service.GetProducts(r.Context(), filter)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to query products")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"products": products,
		"count":    len(products),
	})
}

// GetProduct returns single product details by id.
func (h *Handler) GetProduct(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID format")
		return
	}

	product, err := h.service.GetProduct(r.Context(), id)
	if err != nil {
		if errors.Is(err, ErrProductNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to fetch product")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"product": product})
}

// GetProductBySlug returns full product detail including vehicle compatibility table.
func (h *Handler) GetProductBySlug(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if slug == "" {
		httpx.Error(w, http.StatusBadRequest, "INVALID_SLUG", "Product slug is required")
		return
	}

	detail, err := h.service.GetProductDetail(r.Context(), slug)
	if err != nil {
		if errors.Is(err, ErrProductNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to fetch product detail")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"product": detail})
}

// GetRelatedProducts returns similar parts in the same automotive category.
func (h *Handler) GetRelatedProducts(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID format")
		return
	}

	product, err := h.service.GetProduct(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
		return
	}

	related, err := h.service.GetRelatedProducts(r.Context(), product.CategoryID, id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to fetch related products")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"products": related, "count": len(related)})
}

// GetUserVehicles returns the authenticated customer's garage vehicle list.
func (h *Handler) GetUserVehicles(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	vehicles, err := h.service.GetUserVehicles(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve user garage vehicles")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"vehicles": vehicles})
}

// AddUserVehicle saves a new car into customer garage profile.
func (h *Handler) AddUserVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	var in CreateUserVehicleInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Malformed request payload")
		return
	}

	created, err := h.service.AddUserVehicle(r.Context(), actor.ID, in)
	if err != nil {
		if errors.Is(err, ErrInvalidVehicleData) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_DATA", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to add vehicle to garage")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"vehicle": created})
}

// DeleteUserVehicle removes a vehicle from customer garage.
func (h *Handler) DeleteUserVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid vehicle UUID format")
		return
	}

	if err := h.service.RemoveUserVehicle(r.Context(), id, actor.ID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to remove vehicle")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// MarkDefaultVehicle switches default vehicle used for storefront compatibility matching.
func (h *Handler) MarkDefaultVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid vehicle UUID format")
		return
	}

	if err := h.service.MarkDefaultVehicle(r.Context(), id, actor.ID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to set default vehicle")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// GetMaintenanceMilestones returns periodic service intervals for specified make and model.
func (h *Handler) GetMaintenanceMilestones(w http.ResponseWriter, r *http.Request) {
	makeParam := r.URL.Query().Get("make")
	modelParam := r.URL.Query().Get("model")
	milestones, err := h.service.GetMaintenanceMilestones(r.Context(), makeParam, modelParam)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve milestones")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"milestones": milestones})
}

// CreateMaintenanceMilestone handles admin creation of car line service specifications.
func (h *Handler) CreateMaintenanceMilestone(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can configure maintenance milestones")
		return
	}

	var in MaintenanceMilestone
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	created, err := h.service.CreateMaintenanceMilestone(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"milestone": created})
}

// GetServiceLogs returns recorded service records for customer vehicles.
func (h *Handler) GetServiceLogs(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	vehicleID := r.URL.Query().Get("vehicle_id")
	logs, err := h.service.GetServiceLogs(r.Context(), actor.ID, vehicleID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve service logs")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"logs": logs})
}

// CreateServiceLog persists a newly completed vehicle maintenance check.
func (h *Handler) CreateServiceLog(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	var in CreateServiceLogInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	logEntry, err := h.service.AddServiceLog(r.Context(), actor.ID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"log": logEntry})
}

// DeleteServiceLog removes a service log belonging to the authenticated customer.
func (h *Handler) DeleteServiceLog(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "User must be authenticated")
		return
	}

	idStr := chi.URLParam(r, "id")
	logID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid log UUID format")
		return
	}

	if err := h.service.RemoveServiceLog(r.Context(), actor.ID, logID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete log entry")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// GetBanners returns active marketing banners for the storefront.
func (h *Handler) GetBanners(w http.ResponseWriter, r *http.Request) {
	banners, err := h.service.GetActiveBanners(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve banners")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"banners": banners})
}

// AdminListBanners retrieves all marketing banners for administrative control.
func (h *Handler) AdminListBanners(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage banners")
		return
	}

	banners, err := h.service.GetAllBanners(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve banners")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"banners": banners})
}

// AdminCreateBanner creates a new promotional banner.
func (h *Handler) AdminCreateBanner(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage banners")
		return
	}

	var in CreateBannerInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	created, err := h.service.CreateBanner(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"banner": created})
}

// AdminUpdateBanner modifies existing banner parameters.
func (h *Handler) AdminUpdateBanner(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage banners")
		return
	}

	idStr := chi.URLParam(r, "id")
	bannerID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid banner UUID format")
		return
	}

	var in UpdateBannerInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	updated, err := h.service.UpdateBanner(r.Context(), bannerID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"banner": updated})
}

// AdminDeleteBanner deletes a promotional banner.
func (h *Handler) AdminDeleteBanner(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage banners")
		return
	}

	idStr := chi.URLParam(r, "id")
	bannerID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid banner UUID format")
		return
	}

	if err := h.service.DeleteBanner(r.Context(), bannerID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete banner")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListCategories returns all component categories for management.
func (h *Handler) AdminListCategories(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage categories")
		return
	}

	categories, err := h.service.GetAdminCategories(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve categories")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"categories": categories})
}

// AdminCreateCategory handles creating a new automotive category.
func (h *Handler) AdminCreateCategory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage categories")
		return
	}

	var in CreateCategoryInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	created, err := h.service.CreateCategory(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"category": created})
}

// AdminUpdateCategory modifies existing component category properties.
func (h *Handler) AdminUpdateCategory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage categories")
		return
	}

	idStr := chi.URLParam(r, "id")
	categoryID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid category UUID format")
		return
	}

	var in UpdateCategoryInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	updated, err := h.service.UpdateCategory(r.Context(), categoryID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"category": updated})
}

// AdminDeleteCategory removes a component category.
func (h *Handler) AdminDeleteCategory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage categories")
		return
	}

	idStr := chi.URLParam(r, "id")
	categoryID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid category UUID format")
		return
	}

	if err := h.service.DeleteCategory(r.Context(), categoryID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete category")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListBrands returns all automotive brands for administration.
func (h *Handler) AdminListBrands(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage brands")
		return
	}

	brands, err := h.service.GetBrands(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve brands")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"brands": brands})
}

// AdminCreateBrand creates a new brand or OEM manufacturer.
func (h *Handler) AdminCreateBrand(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage brands")
		return
	}

	var in CreateBrandInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	created, err := h.service.CreateBrand(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"brand": created})
}

// AdminUpdateBrand modifies an existing automotive brand.
func (h *Handler) AdminUpdateBrand(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage brands")
		return
	}

	idStr := chi.URLParam(r, "id")
	brandID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid brand UUID format")
		return
	}

	var in UpdateBrandInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	updated, err := h.service.UpdateBrand(r.Context(), brandID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"brand": updated})
}

// AdminDeleteBrand removes an automotive brand.
func (h *Handler) AdminDeleteBrand(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage brands")
		return
	}

	idStr := chi.URLParam(r, "id")
	brandID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid brand UUID format")
		return
	}

	if err := h.service.DeleteBrand(r.Context(), brandID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete brand")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListVehicles returns vehicle specifications.
func (h *Handler) AdminListVehicles(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage vehicles")
		return
	}

	makeQuery := r.URL.Query().Get("make")
	vehicles, err := h.service.GetVehicles(r.Context(), makeQuery)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve vehicles")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"vehicles": vehicles})
}

// AdminCreateVehicle inserts a new automobile model specification.
func (h *Handler) AdminCreateVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage vehicles")
		return
	}

	var in CreateVehicleInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	created, err := h.service.CreateVehicle(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"vehicle": created})
}

// AdminUpdateVehicle modifies an existing automotive specification.
func (h *Handler) AdminUpdateVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage vehicles")
		return
	}

	idStr := chi.URLParam(r, "id")
	vehicleID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid vehicle UUID format")
		return
	}

	var in UpdateVehicleInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}

	updated, err := h.service.UpdateVehicle(r.Context(), vehicleID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"vehicle": updated})
}

// AdminDeleteVehicle removes an automotive model specification.
func (h *Handler) AdminDeleteVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage vehicles")
		return
	}

	idStr := chi.URLParam(r, "id")
	vehicleID, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid vehicle UUID format")
		return
	}

	if err := h.service.DeleteVehicle(r.Context(), vehicleID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete vehicle")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// GetSiteSettings returns website header, footer, and commitment configurations.
func (h *Handler) GetSiteSettings(w http.ResponseWriter, r *http.Request) {
	settings, err := h.service.GetSiteSettings(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve site settings")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": settings})
}

// AdminGetSiteSettings returns website CMS settings for administrator inspection.
func (h *Handler) AdminGetSiteSettings(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can view site settings")
		return
	}

	settings, err := h.service.GetSiteSettings(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve site settings")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": settings})
}

// AdminUpdateSiteSettings persists updated CMS configurations.
func (h *Handler) AdminUpdateSiteSettings(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can modify site settings")
		return
	}

	var in UpdateSiteSettingsInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}

	updated, err := h.service.UpdateSiteSettings(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to update site settings")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": updated})
}

// GetHomeOverview returns aggregated metadata for the storefront homepage.
func (h *Handler) GetHomeOverview(w http.ResponseWriter, r *http.Request) {
	overview, err := h.service.GetHomeOverview(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve overview")
		return
	}
	httpx.JSON(w, http.StatusOK, overview)
}

