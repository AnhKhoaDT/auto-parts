package authz

import (
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/httpx"
)

func init() {
	httpx.SetRateIdentity(func(r *http.Request) string {
		actor, err := GetActor(r.Context())
		if err != nil {
			return ""
		}
		return actor.ID.String()
	})
}

// RequireRole rejects requests whose authenticated actor lacks one of the allowed roles.
func RequireRole(roles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		if trimmed := strings.ToUpper(strings.TrimSpace(role)); trimmed != "" {
			allowed[trimmed] = struct{}{}
		}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			actor, err := GetActor(r.Context())
			if err != nil {
				httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
				return
			}
			if _, ok := allowed[strings.ToUpper(strings.TrimSpace(actor.Role))]; !ok {
				httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Insufficient permissions")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
