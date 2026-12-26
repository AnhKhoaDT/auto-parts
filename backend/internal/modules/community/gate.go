package community

import (
	"context"
	"log/slog"
	"net/http"

	"autoparts-backend/internal/platform/httpx"
)

// ForumEnabledFunc reports whether the admin has opened the forum.
type ForumEnabledFunc func(ctx context.Context) (bool, error)

// SetForumEnabled wires the admin's on/off switch.
func (h *Handler) SetForumEnabled(check ForumEnabledFunc) { h.forumEnabled = check }

// whenForumOpen guards every non-admin route and stays closed when it cannot tell.
func (h *Handler) whenForumOpen(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		open := false
		if h.forumEnabled != nil {
			var err error
			if open, err = h.forumEnabled(r.Context()); err != nil {
				slog.Error("check forum switch", "error", err)
			}
		}
		if !open {
			httpx.Error(w, http.StatusForbidden, "ERR_FORUM_DISABLED", "The forum is not open yet")
			return
		}
		next.ServeHTTP(w, r)
	})
}
