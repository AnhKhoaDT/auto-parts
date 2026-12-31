package chat

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

// isMissingUser reports a foreign-key failure on the user, i.e. the session
// belongs to an account that has since been deleted.
func isMissingUser(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

// Handler exposes HTTP endpoints for customer and admin support messaging.
type Handler struct {
	svc *Service

	upload http.HandlerFunc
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
		cr.With(httpx.RateLimit(30, time.Minute)).Post("/chat/my/messages", h.SendMyMessage)
		cr.Get("/chat/conversations", h.ListMyConversations)
		cr.Post("/chat/seller/{sellerID}/open", h.OpenSellerConversation)
		cr.Get("/chat/conversations/{id}/messages", h.GetMyConversationMessages)
		cr.With(httpx.RateLimit(30, time.Minute)).Post("/chat/conversations/{id}/messages", h.SendMyConversationMessage)
		cr.Get("/chat/stream", h.StreamMyChat)
		h.mountUpload(cr, "/chat/upload")
	})
}

// RegisterSellerRoutes mounts seller-scoped chat inbox endpoints under /api/v1/seller.
func (h *Handler) RegisterSellerRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, lookup authz.SellerLookupFunc) {
	r.Route("/seller/chat", func(sr chi.Router) {
		sr.Use(authMiddleware, authz.RequireApprovedSeller(lookup))
		sr.Get("/conversations", h.SellerListConversations)
		sr.Get("/conversations/{id}/messages", h.SellerGetMessages)
		sr.With(httpx.RateLimit(30, time.Minute)).Post("/conversations/{id}/messages", h.SellerSendMessage)
		sr.Get("/stream", h.SellerStreamChat)
		h.mountUpload(sr, "/upload")
	})
}

// RegisterAdminRoutes mounts admin inbox endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(ar chi.Router) {
		ar.Use(authMiddleware)
		ar.Get("/chat/conversations", h.AdminListConversations)
		ar.Get("/chat/conversations/{id}/messages", h.AdminGetMessages)
		ar.Post("/chat/conversations/{id}/messages", h.AdminSendMessage)
		ar.Get("/chat/stream", h.AdminStreamChat)
		h.mountUpload(ar, "/chat/upload")
	})
}

func (h *Handler) mountUpload(r chi.Router, path string) {
	if h.upload != nil {
		r.With(httpx.RateLimit(10, time.Minute)).Post(path, h.upload)
	}
}

func parseChatPagination(r *http.Request) (*time.Time, int) {
	limit := 30
	if rawLimit := r.URL.Query().Get("limit"); rawLimit != "" {
		if parsed, err := strconv.Atoi(rawLimit); err == nil && parsed > 0 && parsed <= 100 {
			limit = parsed
		}
	}
	var before *time.Time
	if rawBefore := strings.TrimSpace(r.URL.Query().Get("before")); rawBefore != "" {
		if t, err := time.Parse(time.RFC3339Nano, rawBefore); err == nil {
			before = &t
		}
	}
	return before, limit
}

// GetMyChat returns the authenticated user's support conversation and messages.
func (h *Handler) GetMyChat(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	markRead := r.URL.Query().Get("mark_read") != "false"
	before, limit := parseChatPagination(r)
	conv, msgs, hasMore, err := h.svc.GetMyChat(r.Context(), actor.ID, markRead, before, limit)
	if isMissingUser(err) {
		httpx.Error(w, http.StatusUnauthorized, "USER_NOT_FOUND", "Account does not exist")
		return
	}
	if err != nil {
		if r.Context().Err() == nil {
			slog.Error("load chat failed", "error", err)
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load chat")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"conversation": conv,
		"messages":     msgs,
		"has_more":     hasMore,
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
	if isMissingUser(err) {
		httpx.Error(w, http.StatusUnauthorized, "USER_NOT_FOUND", "Account does not exist")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"message": msg})
}

func (h *Handler) ListMyConversations(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	convs, err := h.svc.ListUserConversations(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not list conversations")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversations": convs})
}

func (h *Handler) OpenSellerConversation(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	sellerID, err := uuid.Parse(chi.URLParam(r, "sellerID"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid seller ID")
		return
	}
	conv, err := h.svc.OpenSellerConversation(r.Context(), actor.ID, sellerID)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "OPEN_FAILED", "Could not open seller conversation")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversation": conv})
}

func (h *Handler) GetMyConversationMessages(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	before, limit := parseChatPagination(r)
	conv, msgs, hasMore, err := h.svc.GetUserConversationMessages(r.Context(), actor.ID, convID, before, limit)
	if err != nil {
		if err.Error() == "forbidden" {
			httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Conversation access denied")
			return
		}
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Conversation not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversation": conv, "messages": msgs, "has_more": hasMore})
}

func (h *Handler) SendMyConversationMessage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	var in SendMessageInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	msg, err := h.svc.SendUserConversationMessage(r.Context(), actor.ID, convID, in)
	if err != nil {
		if err.Error() == "forbidden" {
			httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Conversation access denied")
			return
		}
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"message": msg})
}

func (h *Handler) SellerListConversations(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	convs, err := h.svc.ListSellerConversations(r.Context(), sellerID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not list seller conversations")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversations": convs})
}

func (h *Handler) SellerGetMessages(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	before, limit := parseChatPagination(r)
	conv, msgs, hasMore, err := h.svc.GetSellerConversationMessages(r.Context(), sellerID, convID, before, limit)
	if err != nil {
		if err.Error() == "forbidden" {
			httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Conversation access denied")
			return
		}
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Conversation not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"conversation": conv, "messages": msgs, "has_more": hasMore})
}

func (h *Handler) SellerSendMessage(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	convID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid conversation ID")
		return
	}
	var in SendMessageInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	msg, err := h.svc.SendSellerMessage(r.Context(), actor.ID, sellerID, convID, in)
	if err != nil {
		if err.Error() == "forbidden" {
			httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Conversation access denied")
			return
		}
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"message": msg})
}

func (h *Handler) SellerStreamChat(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	ch, unsub := h.svc.Hub().SubscribeSeller(sellerID)
	defer unsub()
	writeSSE(w, r, ch)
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
	before, limit := parseChatPagination(r)
	conv, msgs, hasMore, err := h.svc.GetAdminMessages(r.Context(), convID, before, limit)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Conversation not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"conversation": conv,
		"messages":     msgs,
		"has_more":     hasMore,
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

// StreamMyChat pushes realtime chat updates for the authenticated customer via SSE.
func (h *Handler) StreamMyChat(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	ch, unsub := h.svc.Hub().SubscribeUser(actor.ID)
	defer unsub()
	writeSSE(w, r, ch)
}

// AdminStreamChat pushes realtime customer and order-card chat events to connected admins via SSE.
func (h *Handler) AdminStreamChat(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin permission required")
		return
	}
	ch, unsub := h.svc.Hub().SubscribeAdmin()
	defer unsub()
	writeSSE(w, r, ch)
}

func writeSSE(w http.ResponseWriter, r *http.Request, ch <-chan StreamEvent) {
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	_, _ = fmt.Fprint(w, ": connected\n\n")
	_ = rc.Flush()

	keepalive := time.NewTicker(25 * time.Second)
	defer keepalive.Stop()

	for {
		select {
		case <-r.Context().Done():
			return
		case evt := <-ch:
			payload, err := json.Marshal(evt)
			if err != nil {
				continue
			}
			_, _ = fmt.Fprintf(w, "data: %s\n\n", payload)
			_ = rc.Flush()
		case <-keepalive.C:
			_, _ = fmt.Fprint(w, ": ping\n\n")
			_ = rc.Flush()
		}
	}
}
