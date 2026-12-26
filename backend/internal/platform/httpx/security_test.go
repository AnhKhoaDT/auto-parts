package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
)

func TestRouteKeyIgnoresPathValues(t *testing.T) {
	var got string
	r := chi.NewRouter()
	r.Route("/api/v1", func(api chi.Router) {
		api.With(func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
				got = routeKey(req)
				next.ServeHTTP(w, req)
			})
		}).Get("/orders/{code}", func(http.ResponseWriter, *http.Request) {})
	})
	r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/v1/orders/KV-2026-1234", nil))
	if got != "/api/v1/orders/{code}" {
		t.Fatalf("route key = %q", got)
	}
}

func TestInvalidationPattern(t *testing.T) {
	cases := []struct {
		path, auth, want string
	}{
		{"/api/v1/auth/login", "", ""},
		{"/api/v1/quotes", "", ""},
		{"/api/v1/posts/abc/like", "", "etag:/api/v1/posts*"},
		{"/api/v1/comments/1/like", "", "etag:/api/v1/posts*"},
		{"/api/v1/warranties/W1/activate", "", "etag:/api/v1/warranties*"},
		{"/api/v1/admin/products", "Bearer x", "etag:*"},
		{"/api/v1/admin/quotes/1/status", "Bearer x", "etag:*"},
	}
	for _, c := range cases {
		req := httptest.NewRequest(http.MethodPost, c.path, nil)
		if c.auth != "" {
			req.Header.Set("Authorization", c.auth)
		}
		if got := invalidationPattern(req); got != c.want {
			t.Errorf("%s: got %q, want %q", c.path, got, c.want)
		}
	}
}
