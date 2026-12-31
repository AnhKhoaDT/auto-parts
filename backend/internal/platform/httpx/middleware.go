package httpx

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5/middleware"
)

// RequestLogger logs every incoming HTTP request with its status code and server execution time.
func RequestLogger(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)

		next.ServeHTTP(ww, r)

		duration := time.Since(start)
		status := ww.Status()
		// The client went away mid-request (navigation, abort): the handler's
		// "context canceled" failure was never delivered, so log it as 499.
		if status >= 500 && errors.Is(r.Context().Err(), context.Canceled) {
			status = 499
		}
		slog.Info("http_request",
			"method", r.Method,
			"path", r.URL.RequestURI(),
			"status", status,
			"duration_ms", float64(duration.Microseconds())/1000.0,
			"request_id", middleware.GetReqID(r.Context()),
			"client_ip", r.RemoteAddr,
		)
	})
}

// Cors enables credentialed requests from ALLOWED_ORIGINS, plus local and LAN origins in development.
func Cors(isDev bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler { return cors(next, isDev) }
}

func cors(next http.Handler, isDev bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if isAllowedOrigin(origin, isDev) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, X-Request-ID, If-None-Match, X-Visitor-Id")
			w.Header().Set("Access-Control-Expose-Headers", "ETag")
			w.Header().Set("Vary", "Origin")
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// SecurityHeaders sets defensive HTTP response headers against sniffing, clickjacking, and downgrade attacks.
func SecurityHeaders(isProd bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("X-Frame-Options", "DENY")
			w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
			w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
			if isProd {
				w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
			}
			next.ServeHTTP(w, r)
		})
	}
}

// isAllowedOrigin permits ALLOWED_ORIGINS entries, and in development loopback and private IPs.
func isAllowedOrigin(origin string, isDev bool) bool {
	if origin == "" {
		return false
	}

	if rawAllowed := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS")); rawAllowed != "" {
		for _, item := range strings.Split(rawAllowed, ",") {
			if strings.EqualFold(strings.TrimSpace(item), origin) {
				return true
			}
		}
	}

	u, err := url.Parse(origin)
	if err != nil || !isDev {
		return false
	}

	hostname := u.Hostname()
	if hostname == "localhost" || hostname == "127.0.0.1" {
		return true
	}

	ip := net.ParseIP(hostname)
	return ip != nil && (ip.IsPrivate() || ip.IsLoopback())
}
