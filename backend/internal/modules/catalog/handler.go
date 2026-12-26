package catalog

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Handler processes HTTP requests for catalog search and customer garage.
type Handler struct {
	smsAvailable bool
	b2bAvailable bool

	service Service
	audit   *audit.Service
}

// NewHandler creates a catalog HTTP handler instance.
func NewHandler(service Service, auditSvc ...*audit.Service) *Handler {
	var a *audit.Service
	if len(auditSvc) > 0 {
		a = auditSvc[0]
	}
	return &Handler{service: service, audit: a}
}

func (h *Handler) logAudit(r *http.Request, action, entityType, entityID, desc string, meta map[string]any) {
	if h.audit == nil {
		return
	}
	var actorID *uuid.UUID
	email := ""
	role := "SYSTEM"
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		id := actor.ID
		actorID = &id
		email = actor.Email
		role = actor.Role
	}
	h.audit.Log(audit.CreateLogInput{
		ActorID:     actorID,
		ActorEmail:  email,
		ActorRole:   role,
		Action:      action,
		EntityType:  entityType,
		EntityID:    entityID,
		Description: desc,
		Metadata:    meta,
		IPAddress:   r.RemoteAddr,
		Status:      "SUCCESS",
	})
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
		garage.Put("/admin/maintenance/milestones/{id}", h.UpdateMaintenanceMilestone)
		garage.Delete("/admin/maintenance/milestones/{id}", h.DeleteMaintenanceMilestone)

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

		// Inventory & Products admin CRUD endpoints
		garage.Get("/admin/products", h.AdminListProducts)
		garage.Get("/admin/moderation/products", h.AdminListModeration)
		garage.Patch("/admin/moderation/products/{id}", h.AdminModerateProduct)
		garage.Post("/admin/products", h.AdminCreateProduct)
		garage.Post("/admin/products/import", h.AdminImportProducts)
		garage.Put("/admin/products/{id}", h.AdminUpdateProduct)
		garage.Patch("/admin/products/{id}/stock", h.AdminAdjustProductStock)
		garage.Delete("/admin/products/{id}", h.AdminDeleteProduct)
		garage.Get("/admin/products/{id}/tiers", h.AdminListProductTiers)
		garage.Post("/admin/products/{id}/tiers", h.AdminCreateProductTier)
		garage.Put("/admin/tiers/{tierId}", h.AdminUpdateProductTier)
		garage.Delete("/admin/tiers/{tierId}", h.AdminDeleteProductTier)

		// Fitment compatibility matrix endpoints
		garage.Get("/admin/fitment", h.AdminListFitment)
		garage.Post("/admin/products/{id}/compatibilities", h.AdminUpsertCompatibility)
		garage.Delete("/admin/products/{id}/compatibilities/{vehicleId}", h.AdminDeleteCompatibility)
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
	if mk := strings.TrimSpace(q.Get("make")); mk != "" && !strings.EqualFold(mk, "ALL") {
		filter.Make = &mk
	}
	if md := strings.TrimSpace(q.Get("model")); md != "" && !strings.EqualFold(md, "ALL") {
		filter.Model = &md
	}
	filter.Year, _ = strconv.Atoi(q.Get("year"))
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
	h.logAudit(r, "GARAGE_VEHICLE_ADD", "USER_VEHICLE", created.ID.String(), "Added vehicle "+in.Make+" "+in.Model, nil)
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "GARAGE_VEHICLE_REMOVE", "USER_VEHICLE", id.String(), "Removed garage vehicle "+id.String(), nil)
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
	h.logAudit(r, "GARAGE_VEHICLE_DEFAULT", "USER_VEHICLE", id.String(), "Set default garage vehicle "+id.String(), nil)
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
	if err != nil || !canManage(r, actor.Role) {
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
	h.logAudit(r, "MAINTENANCE_MILESTONE_CREATE", "VEHICLE", created.ID.String(), "Created maintenance milestone "+created.Title, nil)
}

// UpdateMaintenanceMilestone edits one curated milestone.
func (h *Handler) UpdateMaintenanceMilestone(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can configure maintenance milestones")
		return
	}
	id, idErr := uuid.Parse(chi.URLParam(r, "id"))
	var in MaintenanceMilestone
	if idErr != nil || json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10)).Decode(&in) != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid request")
		return
	}
	in.ID = id
	updated, err := h.service.UpdateMaintenanceMilestone(r.Context(), in)
	if errors.Is(err, ErrNotFound) {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Milestone not found")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", "Check the title and mileage")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"milestone": updated})
	h.logAudit(r, "MAINTENANCE_MILESTONE_UPDATE", "VEHICLE", id.String(), "Updated maintenance milestone "+updated.Title, nil)
}

// DeleteMaintenanceMilestone removes one curated milestone.
func (h *Handler) DeleteMaintenanceMilestone(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can configure maintenance milestones")
		return
	}
	id, idErr := uuid.Parse(chi.URLParam(r, "id"))
	if idErr != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid request")
		return
	}
	switch err := h.service.DeleteMaintenanceMilestone(r.Context(), id); {
	case errors.Is(err, ErrNotFound):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Milestone not found")
	case err != nil:
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete the milestone")
	default:
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
		h.logAudit(r, "MAINTENANCE_MILESTONE_DELETE", "VEHICLE", id.String(), "Deleted maintenance milestone", nil)
	}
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
	h.logAudit(r, "SERVICE_LOG_CREATE", "MAINTENANCE", logEntry.ID.String(), "Created maintenance service log", nil)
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "SERVICE_LOG_DELETE", "MAINTENANCE", logID.String(), "Deleted log entry "+logID.String(), nil)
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
	if err != nil || !canManage(r, actor.Role) {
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
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"banner": created})
	h.logAudit(r, "BANNER_CREATE", "BANNER", created.ID.String(), "Created banner "+created.Title, nil)
}

// AdminUpdateBanner modifies existing banner parameters.
func (h *Handler) AdminUpdateBanner(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"banner": updated})
	h.logAudit(r, "BANNER_UPDATE", "BANNER", bannerID.String(), "Updated banner "+updated.Title, nil)
}

// AdminDeleteBanner deletes a promotional banner.
func (h *Handler) AdminDeleteBanner(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "BANNER_DELETE", "BANNER", bannerID.String(), "Deleted banner "+bannerID.String(), nil)
}

// AdminListCategories returns all component categories for management.
func (h *Handler) AdminListCategories(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"category": created})
	h.logAudit(r, "CATEGORY_CREATE", "CATEGORY", created.Code, "Created category "+created.Name, map[string]any{"code": created.Code, "slug": created.Slug})
}

// AdminUpdateCategory modifies existing component category properties.
func (h *Handler) AdminUpdateCategory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"category": updated})
	h.logAudit(r, "CATEGORY_UPDATE", "CATEGORY", updated.Code, "Updated category "+updated.Name, map[string]any{"code": updated.Code, "slug": updated.Slug, "isActive": updated.IsActive})
}

// AdminDeleteCategory removes a component category.
func (h *Handler) AdminDeleteCategory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "CATEGORY_DELETE", "CATEGORY", categoryID.String(), "Deleted category "+categoryID.String(), nil)
}

// AdminListBrands returns all automotive brands for administration.
func (h *Handler) AdminListBrands(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"brand": created})
	h.logAudit(r, "BRAND_CREATE", "BRAND", created.Slug, "Created brand "+created.Name, nil)
}

// AdminUpdateBrand modifies an existing automotive brand.
func (h *Handler) AdminUpdateBrand(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"brand": updated})
	h.logAudit(r, "BRAND_UPDATE", "BRAND", updated.Slug, "Updated brand "+updated.Name, nil)
}

// AdminDeleteBrand removes an automotive brand.
func (h *Handler) AdminDeleteBrand(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "BRAND_DELETE", "BRAND", brandID.String(), "Deleted brand "+brandID.String(), nil)
}

// AdminListVehicles returns vehicle specifications.
func (h *Handler) AdminListVehicles(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]interface{}{"vehicle": created})
	h.logAudit(r, "VEHICLE_CREATE", "VEHICLE", created.ID.String(), "Created vehicle "+created.Make+" "+created.Model, nil)
}

// AdminUpdateVehicle modifies an existing automotive specification.
func (h *Handler) AdminUpdateVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{"vehicle": updated})
	h.logAudit(r, "VEHICLE_UPDATE", "VEHICLE", vehicleID.String(), "Updated vehicle "+updated.Make+" "+updated.Model, nil)
}

// AdminDeleteVehicle removes an automotive model specification.
func (h *Handler) AdminDeleteVehicle(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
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
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "VEHICLE_DELETE", "VEHICLE", vehicleID.String(), "Deleted vehicle "+vehicleID.String(), nil)
}

// GetSiteSettings returns website header, footer, and commitment configurations.
func (h *Handler) GetSiteSettings(w http.ResponseWriter, r *http.Request) {
	settings, err := h.service.GetSiteSettings(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve site settings")
		return
	}
	settings.SMSAvailable, settings.B2BAvailable = h.smsAvailable, h.b2bAvailable
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": settings})
}

// SetB2BAvailable tells clients whether wholesale pricing can be offered at all.
func (h *Handler) SetB2BAvailable(v bool) { h.b2bAvailable = v }

// SetSMSAvailable tells clients whether phone activation can be offered at all.
func (h *Handler) SetSMSAvailable(v bool) { h.smsAvailable = v }

// AdminGetSiteSettings returns website CMS settings for administrator inspection.
func (h *Handler) AdminGetSiteSettings(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can view site settings")
		return
	}

	settings, err := h.service.GetSiteSettings(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve site settings")
		return
	}
	settings.SMSAvailable, settings.B2BAvailable = h.smsAvailable, h.b2bAvailable
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": settings})
}

// AdminUpdateSiteSettings persists updated CMS configurations.
func (h *Handler) AdminUpdateSiteSettings(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can modify site settings")
		return
	}

	var in UpdateSiteSettingsInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}

	if err := validateSiteSettings(in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	updated, err := h.service.UpdateSiteSettings(r.Context(), in)
	if err != nil {
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"settings": updated})
	h.logAudit(r, "SETTINGS_UPDATE", "SETTINGS", "default", "Updated site settings configuration", nil)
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

// AdminListProducts returns paginated (50/page) products with shelf metadata.
func (h *Handler) AdminListProducts(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage inventory")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	var catID *uuid.UUID
	if cStr := q.Get("categoryId"); cStr != "" {
		if parsed, err := uuid.Parse(cStr); err == nil {
			catID = &parsed
		}
	}
	var brandID *uuid.UUID
	if bStr := q.Get("brandId"); bStr != "" {
		if parsed, err := uuid.Parse(bStr); err == nil {
			brandID = &parsed
		}
	}
	var shopID *uuid.UUID
	if parsed, err := uuid.Parse(q.Get("sellerId")); err == nil {
		shopID = &parsed
	}
	res, err := h.service.GetAdminProducts(r.Context(), AdminProductFilter{
		SellerID:    shopID,
		CategoryID:  catID,
		BrandID:     brandID,
		StockStatus: q.Get("stockStatus"),
		Search:      q.Get("search"),
		Page:        page,
		Limit:       limit,
	})
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve inventory")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminCreateProduct creates a new spare part SKU.
func (h *Handler) AdminCreateProduct(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can create products")
		return
	}
	var in CreateProductInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}
	created, err := h.service.CreateProduct(r.Context(), in)
	if err != nil {
		writeProductError(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"product": created})
	h.logAudit(r, "PRODUCT_CREATE", "PRODUCT", created.SKU, "Created product "+created.Name, nil)
}

// AdminImportProducts bulk-upserts spare parts parsed from a CSV/Excel file.
func (h *Handler) AdminImportProducts(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can import products")
		return
	}
	var payload struct {
		Rows   []ImportProductRow `json:"rows"`
		DryRun bool               `json:"dry_run"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}
	res, err := h.service.BulkImportProducts(r.Context(), payload.Rows, payload.DryRun)
	if errors.Is(err, ErrSellerUnverified) {
		writeProductError(w, err)
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "IMPORT_FAILED", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, res)
	if payload.DryRun {
		return
	}
	h.logAudit(r, "PRODUCT_IMPORT", "PRODUCT", "BULK", "Imported CSV products", map[string]any{"created": res.Created, "updated": res.Updated, "errors": len(res.Errors)})
}

// AdminUpdateProduct updates an existing spare part SKU.
func (h *Handler) AdminUpdateProduct(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can update products")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	var in UpdateProductInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}
	updated, err := h.service.UpdateProduct(r.Context(), id, in)
	if err != nil {
		writeProductError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"product": updated})
	h.logAudit(r, "PRODUCT_UPDATE", "PRODUCT", updated.SKU, "Updated product "+updated.Name, nil)
}

// AdminAdjustProductStock updates stock quantity and shelf bin location.
func (h *Handler) AdminAdjustProductStock(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can adjust inventory")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	var in AdjustStockInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}
	updated, err := h.service.AdjustProductStock(r.Context(), id, in)
	if err != nil {
		writeProductError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"product": updated})
	h.logAudit(r, "INVENTORY_UPDATE", "PRODUCT", updated.SKU, "Adjusted stock/shelf for "+updated.Name, map[string]any{
		"stockQuantity":     updated.StockQuantity,
		"warehouseLocation": updated.WarehouseLocation,
	})
}

// AdminDeleteProduct deletes a product SKU from inventory.
func (h *Handler) AdminDeleteProduct(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can delete products")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	if err := h.service.DeleteProduct(r.Context(), id); err != nil {
		if errors.Is(err, ErrProductNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete product")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	h.logAudit(r, "PRODUCT_DELETE", "PRODUCT", id.String(), "Deleted product "+id.String(), nil)
}

// AdminListProductTiers returns all quality/price tiers for a product.
func (h *Handler) AdminListProductTiers(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage product tiers")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	tiers, err := h.service.ListProductTiers(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to list product tiers")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"tiers": tiers})
}

// AdminCreateProductTier creates a new quality/price tier for a product.
func (h *Handler) AdminCreateProductTier(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage product tiers")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	var in UpsertProductTierInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	tier, err := h.service.CreateProductTier(r.Context(), id, in)
	if err != nil {
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"tier": tier})
}

// AdminUpdateProductTier updates an existing product tier.
func (h *Handler) AdminUpdateProductTier(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage product tiers")
		return
	}
	tierID, err := uuid.Parse(chi.URLParam(r, "tierId"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid tier UUID")
		return
	}
	var in UpsertProductTierInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}
	tier, err := h.service.UpdateProductTier(r.Context(), tierID, in)
	if err != nil {
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"tier": tier})
}

// AdminDeleteProductTier removes a product tier.
func (h *Handler) AdminDeleteProductTier(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage product tiers")
		return
	}
	tierID, err := uuid.Parse(chi.URLParam(r, "tierId"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid tier UUID")
		return
	}
	if err := h.service.DeleteProductTier(r.Context(), tierID); err != nil {
		writeCatalogError(w, err, http.StatusInternalServerError, "INTERNAL_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListFitment returns paginated fitment matrix with batch-loaded compatibilities.
func (h *Handler) AdminListFitment(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage fitment")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.service.GetFitmentMatrix(r.Context(), q.Get("search"), page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve fitment matrix")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminUpsertCompatibility links a vehicle model to a product.
func (h *Handler) AdminUpsertCompatibility(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage fitment")
		return
	}
	productID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	var in UpsertCompatibilityInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid JSON payload")
		return
	}
	if err := h.service.UpsertCompatibility(r.Context(), productID, in); err != nil {
		writeCatalogError(w, err, http.StatusBadRequest, "BAD_REQUEST")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "linked"})
	h.logAudit(r, "FITMENT_LINK", "PRODUCT", productID.String(), "Linked vehicle "+in.VehicleID.String()+" to product", nil)
}

// AdminDeleteCompatibility unlinks a vehicle model from a product.
func (h *Handler) AdminDeleteCompatibility(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !canManage(r, actor.Role) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage fitment")
		return
	}
	productID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product UUID")
		return
	}
	vehicleID, err := uuid.Parse(chi.URLParam(r, "vehicleId"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid vehicle UUID")
		return
	}
	if err := h.service.DeleteCompatibility(r.Context(), productID, vehicleID); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to unlink compatibility")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "unlinked"})
	h.logAudit(r, "FITMENT_UNLINK", "PRODUCT", productID.String(), "Unlinked vehicle "+vehicleID.String()+" from product", nil)
}

func writeProductError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrSellerUnverified):
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_UNVERIFIED", err.Error())
	case errors.Is(err, ErrInvalidProduct):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	case errors.Is(err, ErrDuplicateProduct):
		httpx.Error(w, http.StatusConflict, "DUPLICATE_SKU", err.Error())
	case errors.Is(err, ErrInvalidReference):
		httpx.Error(w, http.StatusBadRequest, "INVALID_REFERENCE", err.Error())
	case errors.Is(err, ErrProductNotFound):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
	default:
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not save product")
	}
}

// writeCatalogError maps repository errors to precise HTTP statuses without leaking SQL text.
func writeCatalogError(w http.ResponseWriter, err error, status int, code string) {
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, ErrNotFound), errors.Is(err, ErrProductNotFound), errors.Is(err, pgx.ErrNoRows):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Record not found")
	case errors.Is(err, ErrInvalidProduct):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	case errors.Is(err, ErrDuplicateTaxonomy):
		httpx.Error(w, http.StatusConflict, "DUPLICATE", err.Error())
	case errors.As(err, &pgErr) && pgErr.Code == "23503":
		httpx.Error(w, http.StatusConflict, "IN_USE", "Record is still referenced by other data")
	case errors.As(err, &pgErr) && pgErr.Code == "23505":
		httpx.Error(w, http.StatusConflict, "DUPLICATE", "Record already exists")
	case errors.As(err, &pgErr):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", "Invalid field value")
	case status >= 500:
		httpx.Error(w, status, code, "Request could not be completed")
	default:
		httpx.Error(w, status, code, err.Error())
	}
}
