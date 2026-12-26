package httpx

import (
	"context"
	"log/slog"
	"net/http"
)

// RequireFeature rejects requests while an admin switch is off, and stays closed when it cannot tell.
func RequireFeature(on func(context.Context) (bool, error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			open, err := on(r.Context())
			if err != nil {
				slog.Error("check feature switch", "error", err)
			}
			if !open || err != nil {
				Error(w, http.StatusForbidden, "ERR_FEATURE_DISABLED", "This feature is turned off")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
