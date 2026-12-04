package warranty

import (
	"encoding/json"
	"net/http"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes HTTP endpoints for QR warranty lookup and activation.
type Handler struct {
	svc *Service
}

// NewHandler constructs a warranty Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts warranty endpoints under /api/v1.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Get("/warranties/lookup", h.Lookup)
	r.Post("/warranties/{code}/activate", h.Activate)
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/warranties/my", h.ListMyWarranties)
	})
}

// Lookup searches warranties by warranty_code or order_code.
func (h *Handler) Lookup(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	list, err := h.svc.Lookup(r.Context(), code)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not lookup warranties")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranties": list})
}

// ListMyWarranties returns all warranties from the authenticated user's orders.
func (h *Handler) ListMyWarranties(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	list, err := h.svc.ListByUser(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load warranties")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranties": list})
}

// Activate activates a PENDING warranty record with installation details.
func (h *Handler) Activate(w http.ResponseWriter, r *http.Request) {
	code := chi.URLParam(r, "code")
	var in ActivateInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	res, err := h.svc.Activate(r.Context(), code, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ACTIVATE_FAILED", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranty": res})
}
