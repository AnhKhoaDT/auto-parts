package b2b

import (
	"encoding/json"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler handles HTTP requests for B2B partner network.
type Handler struct {
	svc *Service
}

// NewHandler constructs a Handler instance.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes registers B2B endpoints on the router.
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Route("/b2b", func(r chi.Router) {
		r.Get("/garages", h.ListGarages)
		r.Get("/metrics", h.GetMetrics)
		r.Post("/garages", h.CreateGarage)
		r.Patch("/garages/{id}/status", h.UpdateStatus)
	})
}

// ListGarages returns all verified partner workshops with RBAC check.
func (h *Handler) ListGarages(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	status := r.URL.Query().Get("status")
	metrics, err := h.svc.GetMetrics(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", err.Error())
		return
	}

	if status != "" {
		filtered, err := h.svc.ListGarages(r.Context(), status)
		if err == nil {
			metrics.Garages = filtered
		}
	}

	httpx.JSON(w, http.StatusOK, metrics)
}

// GetMetrics returns aggregated financial and partner statistics.
func (h *Handler) GetMetrics(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	metrics, err := h.svc.GetMetrics(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, metrics)
}

// CreateGarage creates a new workshop partner record.
func (h *Handler) CreateGarage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	var in CreateGarageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", "Invalid payload")
		return
	}

	garage, err := h.svc.CreateGarage(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "VALIDATION_FAILED", err.Error())
		return
	}

	httpx.JSON(w, http.StatusCreated, map[string]any{"garage": garage})
}

// UpdateStatus updates partnership active state.
func (h *Handler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	idStr := chi.URLParam(r, "id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid garage ID")
		return
	}

	var in UpdateGarageStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", "Invalid payload")
		return
	}

	if err := h.svc.UpdateGarageStatus(r.Context(), id, in.Status); err != nil {
		httpx.Error(w, http.StatusBadRequest, "UPDATE_FAILED", err.Error())
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}
