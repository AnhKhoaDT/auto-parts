package b2b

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
)

// Handler handles HTTP requests for B2B partner network.
type Handler struct {
	svc   *Service
	audit *audit.Service
}

// NewHandler constructs a Handler instance.
func NewHandler(svc *Service, auditSvc ...*audit.Service) *Handler {
	var a *audit.Service
	if len(auditSvc) > 0 {
		a = auditSvc[0]
	}
	return &Handler{svc: svc, audit: a}
}

// RegisterCustomerRoutes registers authenticated GARAGE user endpoints under /api/v1.
func (h *Handler) RegisterCustomerRoutes(r chi.Router) {
	r.Get("/b2b/my-garage", h.GetMyGarage)
}

// RegisterRoutes registers B2B endpoints on the router.
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Route("/b2b", func(r chi.Router) {
		r.Get("/my-garage", h.GetMyGarage)
		r.Get("/unlinked-users", h.ListUnlinkedGarageUsers)
		r.Get("/garages", h.ListGarages)
		r.Get("/garages/{id}", h.GetGarageDetail)
		r.Get("/metrics", h.GetMetrics)
		r.Post("/garages", h.CreateGarage)
		r.Put("/garages/{id}", h.UpdateGarage)
		r.Patch("/garages/{id}/status", h.UpdateStatus)
	})
}

// GetMyGarage returns the authenticated GARAGE user's B2B credit limit and current debt.
func (h *Handler) GetMyGarage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "GARAGE") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Partner garage account required")
		return
	}
	garage, err := h.svc.GetGarageByUserID(r.Context(), actor.ID)
	if err != nil {
		httpx.JSON(w, http.StatusOK, map[string]any{"garage": nil})
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"garage": garage})
}

// ListUnlinkedGarageUsers returns registered GARAGE accounts not yet linked to a B2B partner.
func (h *Handler) ListUnlinkedGarageUsers(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	users, err := h.svc.ListUnlinkedGarageUsers(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"users": users})
}

// ListGarages returns paginated verified partner workshops filtered by status, province, and search.
func (h *Handler) ListGarages(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	metrics, err := h.svc.GetMetrics(r.Context(), q.Get("status"), q.Get("province"), q.Get("search"), page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", err.Error())
		return
	}

	httpx.JSON(w, http.StatusOK, metrics)
}

// GetGarageDetail returns full garage profile and order history.
func (h *Handler) GetGarageDetail(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid garage ID")
		return
	}
	detail, err := h.svc.GetGarageDetail(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Garage not found")
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

// GetMetrics returns aggregated financial and partner statistics.
func (h *Handler) GetMetrics(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}

	metrics, err := h.svc.GetMetrics(r.Context(), "", "", "", 1, 50)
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
		writeGarageError(w, err, "VALIDATION_FAILED")
		return
	}

	httpx.JSON(w, http.StatusCreated, map[string]any{"garage": garage})
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "B2B_GARAGE_CREATE", EntityType: "GARAGE", EntityID: garage.Code,
			Description: "Created B2B garage " + garage.Name, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
}

// UpdateGarage modifies garage details, tier, discount, or credit limit.
func (h *Handler) UpdateGarage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid garage ID")
		return
	}
	var in UpdateGarageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "BAD_REQUEST", "Invalid payload")
		return
	}
	updated, err := h.svc.UpdateGarage(r.Context(), id, in)
	if err != nil {
		writeGarageError(w, err, "UPDATE_FAILED")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"garage": updated})
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "B2B_GARAGE_UPDATE", EntityType: "GARAGE", EntityID: updated.Code,
			Description: "Updated garage " + updated.Name, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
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
		writeGarageError(w, err, "UPDATE_FAILED")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "B2B_GARAGE_STATUS_UPDATE", EntityType: "GARAGE", EntityID: id.String(),
			Description: "Updated garage status to " + in.Status,
			Metadata:    map[string]any{"status": in.Status}, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
}

func writeGarageError(w http.ResponseWriter, err error, code string) {
	switch {
	case errors.Is(err, ErrGarageNotFound):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
	case errors.Is(err, ErrDuplicateGarage):
		httpx.Error(w, http.StatusConflict, "DUPLICATE_GARAGE", err.Error())
	case errors.Is(err, ErrInvalidGarage):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	default:
		httpx.Error(w, http.StatusBadRequest, code, err.Error())
	}
}
