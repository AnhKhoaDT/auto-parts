package review

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// RegisterSellerRoutes lets a shop read and answer reviews of its own products.
func (h *Handler) RegisterSellerRoutes(r chi.Router) {
	r.Get("/reviews", h.manage)
	r.Patch("/reviews/{id}", h.reply)
}

// RegisterAdminRoutes lets admin read every review and hide abusive ones.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware, authz.RequireRole("ADMIN"))
		admin.Get("/reviews", h.manage)
		admin.Patch("/reviews/{id}", h.moderate)
	})
}

func (h *Handler) manage(w http.ResponseWriter, r *http.Request) {
	var shop *uuid.UUID
	if id, err := authz.GetSellerID(r.Context()); err == nil {
		shop = &id
	}
	items, err := h.svc.Manage(r.Context(), shop)
	if err != nil {
		fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

type change struct {
	Reply    string `json:"reply"`
	IsHidden bool   `json:"is_hidden"`
}

func (h *Handler) edit(w http.ResponseWriter, r *http.Request, action string, apply func(uuid.UUID, change) error) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	var in change
	if err != nil || json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in) != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid request")
		return
	}
	in.Reply = strings.TrimSpace(in.Reply)
	switch err := apply(id, in); {
	case errors.Is(err, ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "ERR_REVIEW_INVALID", err.Error())
	case errors.Is(err, ErrNotAllowed):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Review not found")
	case err != nil:
		fail(w, err)
	default:
		h.audit.Record(r, action, "REVIEW", id.String())
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}

func (h *Handler) reply(w http.ResponseWriter, r *http.Request) {
	shop, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	h.edit(w, r, "REVIEW_REPLY", func(id uuid.UUID, in change) error { return h.svc.Reply(r.Context(), id, shop, in.Reply) })
}

func (h *Handler) moderate(w http.ResponseWriter, r *http.Request) {
	h.edit(w, r, "REVIEW_MODERATE", func(id uuid.UUID, in change) error { return h.svc.SetHidden(r.Context(), id, in.IsHidden) })
}
