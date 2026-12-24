package notify

import (
	"context"
	"log/slog"
	"net/http"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts one portal's bell; the portal comes from the path, so it cannot read another's.
func (h *Handler) RegisterRoutes(r chi.Router, prefix string, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(signed chi.Router) {
		signed.Use(authMiddleware)
		signed.Get(prefix, h.list)
		signed.Patch(prefix+"/read-all", h.act(h.svc.SetRead))
		signed.Patch(prefix+"/{id}/read", h.act(h.svc.SetRead))
		signed.Delete(prefix, h.act(h.svc.Delete))
		signed.Delete(prefix+"/{id}", h.act(h.svc.Delete))
	})
}

func fail(w http.ResponseWriter, err error) {
	slog.Error("notification request", "error", err)
	httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load notifications")
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	items, err := h.svc.List(r.Context(), actor.ID, authz.AudienceForPath(r.URL.Path))
	if err != nil {
		fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"notifications": items})
}

type change = func(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error

func (h *Handler) act(apply change) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		actor, err := authz.GetActor(r.Context())
		if err != nil {
			httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
			return
		}
		var id *uuid.UUID
		if raw := chi.URLParam(r, "id"); raw != "" {
			parsed, err := uuid.Parse(raw)
			if err != nil {
				httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid notification id")
				return
			}
			id = &parsed
		}
		if err := apply(r.Context(), actor.ID, authz.AudienceForPath(r.URL.Path), id); err != nil {
			fail(w, err)
			return
		}
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}
