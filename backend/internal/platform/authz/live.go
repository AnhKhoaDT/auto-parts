package authz

import (
	"context"
	"log/slog"
	"net/http"

	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
)

// RequireLiveAccount ends a token early once its account is locked, deleted or no longer admin.
func RequireLiveAccount(lookup func(context.Context, uuid.UUID) (role string, active bool, err error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			actor, err := GetActor(r.Context())
			if err != nil {
				next.ServeHTTP(w, r)
				return
			}
			role, active, err := lookup(r.Context(), actor.ID)
			if err != nil {
				slog.Error("check account", "error", err)
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not check the account")
				return
			}
			if !active || (actor.Role == "ADMIN" && role != "ADMIN") {
				httpx.Error(w, http.StatusUnauthorized, "INVALID_TOKEN", "Token is no longer valid")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
