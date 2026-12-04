package chat

import (
	"encoding/json"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes HTTP endpoints for customer and admin support messaging.
type Handler struct {
	svc *Service
}

// NewHandler constructs a chat Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts customer-facing chat endpoints under /api/v1.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/chat/my", h.GetMyChat)
		cr.Post("/chat/my/messages", h.SendMyMessage)
	})
}

// RegisterAdminRoutes mounts admin inbox endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(ar chi.Router) {
		ar.Use(authMiddleware)
		ar.Get("/chat/conversations", h.AdminListConversations)
		ar.Get("/chat/conversations/{id}/messages", h.AdminGetMessages)
		ar.Post("/chat/conversations/{id}/messages", h.AdminSendMessage)
	})
}

// GetMyChat returns the authenticated user's support conversation and messages.
func (h *Handler) GetMyChat(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	markRead := r.URL.Query().Get("mark_read") != "false"
	conv, msgs, err := h.svc.GetMyChat(r.Context(), actor.ID, markRead)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load chat")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"conversation": conv,
		"messages":     msgs,
	})
}

// SendMyMessage posts a message from the authenticated user to Admin.
func (h *Handler) SendMyMessage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in SendMessageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	msg, err := h.svc.SendUserMessage(r.Context(), actor.ID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"message": msg})
}

// AdminListConversations lists support conversations for Admin with partner metadata.
func (h *Handler) AdminListConversations(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	filter := r.URL.Query().Get("filter")
	search := r.URL.Query().Get("search")
	convs, err := h.svc.ListAdminConversations(r.Context(), filter, search)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not list conversations")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversations": convs})
}

// AdminGetMessages returns messages for a conversation and marks it read by Admin.
func (h *Handler) AdminGetMessages(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	conv, msgs, err := h.svc.GetAdminMessages(r.Context(), convID)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Conversation not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"conversation": conv,
		"messages":     msgs,
	})
}

// AdminSendMessage posts an Admin reply into a customer support conversation.
func (h *Handler) AdminSendMessage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	var in SendMessageInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	msg, err := h.svc.SendAdminMessage(r.Context(), actor.ID, convID, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"message": msg})
}
