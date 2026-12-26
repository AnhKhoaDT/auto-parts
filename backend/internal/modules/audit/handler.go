package audit

import (
	"net/http"
	"strconv"
	"strings"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
)

// Handler exposes HTTP endpoints for administrative audit log inspection.
type Handler struct {
	svc *Service
}

// NewHandler creates an audit HTTP handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterAdminRoutes mounts audit log and notification routes under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware)
		admin.Get("/audit-logs", h.AdminListAuditLogs)
		admin.Get("/notifications", h.AdminListNotifications)
		admin.Patch("/notifications/{id}/read", h.AdminToggleNotificationRead)
		admin.Patch("/notifications/read-all", h.AdminMarkAllNotificationsRead)
		admin.Delete("/notifications/{id}", h.AdminDeleteNotification)
		admin.Delete("/notifications", h.AdminDeleteAllNotifications)
	})
}

// AdminListAuditLogs returns paginated audit logs (50/page default) for administrators.
func (h *Handler) AdminListAuditLogs(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}

	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	from, to := dateRange(q.Get("from"), q.Get("to"))

	res, err := h.svc.List(r.Context(), ListFilter{
		Page:       page,
		Limit:      limit,
		Action:     q.Get("action"),
		ActorRole:  q.Get("role"),
		EntityType: q.Get("entityType"),
		Search:     q.Get("search"),
		From:       from,
		To:         to,
	})
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not retrieve audit logs")
		return
	}

	httpx.JSON(w, http.StatusOK, res)
}
