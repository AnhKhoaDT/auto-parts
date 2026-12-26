package review

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Handler struct {
	svc   *Service
	audit *audit.Service
}

func NewHandler(svc *Service, auditSvc ...*audit.Service) *Handler {
	h := &Handler{svc: svc}
	if len(auditSvc) > 0 {
		h.audit = auditSvc[0]
	}
	return h
}

// RegisterRoutes mounts public review reading and signed-in review writing.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Get("/products/{id}/reviews", h.list)
	r.Group(func(signed chi.Router) {
		signed.Use(authMiddleware)
		signed.Get("/reviews/pending", h.pending)
		signed.With(httpx.RateLimit(20, time.Minute)).Post("/reviews", h.create)
	})
}

func fail(w http.ResponseWriter, err error) {
	slog.Error("review request", "error", err)
	httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load reviews")
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	productID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid product id")
		return
	}
	reviews, err := h.svc.List(r.Context(), productID)
	if err != nil {
		fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": reviews})
}

func (h *Handler) pending(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	items, err := h.svc.Pending(r.Context(), actor.ID)
	if err != nil {
		fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in CreateInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	err = h.svc.Create(r.Context(), actor.ID, in)
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "ERR_REVIEW_INVALID", err.Error())
	case errors.Is(err, ErrNotAllowed):
		httpx.Error(w, http.StatusForbidden, "ERR_REVIEW_NOT_ALLOWED", err.Error())
	case err != nil:
		fail(w, err)
	default:
		h.audit.Record(r, "REVIEW_CREATE", "REVIEW", "")
		httpx.JSON(w, http.StatusCreated, map[string]string{"status": "created"})
	}
}
