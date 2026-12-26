package authz

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
)

// Sign-in, sign-out, profile, phone verification and account deletion stay open.
var activationExempt = []string{"/api/v1/auth/", "/api/v1/seller/auth/"}

// RequireActivation refuses writes from signed-in, non-admin accounts that are not activated.
func RequireActivation(required func(context.Context) (bool, error), activated func(context.Context, uuid.UUID) (bool, error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			actor, err := GetActor(r.Context())
			if err != nil || actor.Role == "ADMIN" || r.Method == http.MethodGet || r.Method == http.MethodHead || exempt(r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}
			on, err := required(r.Context())
			if err != nil {
				// An unreadable switch counts as off, its default, rather than blocking every buyer.
				slog.Error("read activation switch", "error", err)
			}
			if !on || err != nil {
				next.ServeHTTP(w, r)
				return
			}
			ok, err := activated(r.Context(), actor.ID)
			if err != nil {
				slog.Error("check activation", "error", err)
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not check the account")
				return
			}
			if !ok {
				httpx.Error(w, http.StatusForbidden, "ERR_ACCOUNT_NOT_ACTIVATED", "Activate your account to continue")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func exempt(path string) bool {
	for _, prefix := range activationExempt {
		if strings.HasPrefix(path, prefix) {
			return true
		}
	}
	return false
}
