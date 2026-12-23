package audit

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// AdminNotification represents a persisted operational alert in PostgreSQL.
type AdminNotification struct {
	ID        uuid.UUID `json:"id"`
	Type      string    `json:"type"`
	Title     string    `json:"title"`
	Message   string    `json:"message"`
	IsRead    bool      `json:"is_read"`
	LinkTab   string    `json:"link_tab,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

// ListNotifications fetches persisted notifications ordered newest first.
func (r *Repository) ListNotifications(ctx context.Context) ([]AdminNotification, error) {
	query := `
		SELECT id, type, title, message, is_read, link_tab, created_at
		FROM admin_notifications
		ORDER BY created_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list admin notifications: %w", err)
	}
	defer rows.Close()

	items := make([]AdminNotification, 0)
	for rows.Next() {
		var n AdminNotification
		if err := rows.Scan(&n.ID, &n.Type, &n.Title, &n.Message, &n.IsRead, &n.LinkTab, &n.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan admin notification: %w", err)
		}
		items = append(items, n)
	}
	return items, nil
}

// ToggleNotificationRead flips or sets read status for a single notification.
func (r *Repository) ToggleNotificationRead(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `UPDATE admin_notifications SET is_read = NOT is_read WHERE id = $1`, id)
	return err
}

// MarkAllNotificationsRead marks every notification as read.
func (r *Repository) MarkAllNotificationsRead(ctx context.Context) error {
	_, err := r.pool.Exec(ctx, `UPDATE admin_notifications SET is_read = TRUE WHERE is_read = FALSE`)
	return err
}

// DeleteNotification removes a single notification.
func (r *Repository) DeleteNotification(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM admin_notifications WHERE id = $1`, id)
	return err
}

// DeleteAllNotifications clears all notifications from PostgreSQL.
func (r *Repository) DeleteAllNotifications(ctx context.Context) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM admin_notifications`)
	return err
}

// InsertNotification creates a new admin notification record.
func (r *Repository) InsertNotification(ctx context.Context, notifType, title, message, linkTab string) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO admin_notifications (type, title, message, link_tab) VALUES ($1, $2, $3, $4)`,
		notifType, title, message, linkTab,
	)
	return err
}

// AdminListNotifications returns persisted notifications.
func (h *Handler) AdminListNotifications(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	items, err := h.svc.repo.ListNotifications(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load notifications")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"notifications": items})
}

// AdminToggleNotificationRead toggles read state and logs audit trail.
func (h *Handler) AdminToggleNotificationRead(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid notification ID")
		return
	}
	if err := h.svc.repo.ToggleNotificationRead(r.Context(), id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to update notification")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// AdminMarkAllNotificationsRead marks all alerts read and records audit log.
func (h *Handler) AdminMarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	if err := h.svc.repo.MarkAllNotificationsRead(r.Context()); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to mark all notifications read")
		return
	}
	h.svc.Log(CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
		Action: "NOTIFICATION_READ_ALL", EntityType: "SYSTEM",
		Description: "Marked all notifications as read", IPAddress: r.RemoteAddr, Status: "SUCCESS",
	})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// AdminDeleteNotification deletes a notification by ID.
func (h *Handler) AdminDeleteNotification(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid notification ID")
		return
	}
	if err := h.svc.repo.DeleteNotification(r.Context(), id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete notification")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminDeleteAllNotifications clears all notifications and records audit log.
func (h *Handler) AdminDeleteAllNotifications(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	if err := h.svc.repo.DeleteAllNotifications(r.Context()); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to clear notifications")
		return
	}
	h.svc.Log(CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
		Action: "NOTIFICATION_CLEAR_ALL", EntityType: "SYSTEM",
		Description: "Cleared all admin notifications", IPAddress: r.RemoteAddr, Status: "SUCCESS",
	})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}
