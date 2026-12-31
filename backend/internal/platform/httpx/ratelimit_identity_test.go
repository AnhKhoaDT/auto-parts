package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func hit(h http.Handler, path, peer, header string) int {
	req := httptest.NewRequest(http.MethodPost, path, nil)
	req.RemoteAddr = peer
	req.Header.Set("X-Vercel-Forwarded-For", header)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code
}

func TestRateLimitFollowsAccountAndClientHeader(t *testing.T) {
	SetClientIPHeaders([]string{"X-Vercel-Forwarded-For"})
	SetRateIdentity(func(r *http.Request) string { return r.URL.Query().Get("user") })
	t.Cleanup(func() {
		SetClientIPHeaders(nil)
		SetRateIdentity(func(*http.Request) string { return "" })
	})
	ok := http.HandlerFunc(func(http.ResponseWriter, *http.Request) {})

	h := RateLimit(1, time.Minute)(ok)
	hit(h, "/p?user=a", "[::1]:1", "198.51.100.1")
	if got := hit(h, "/p?user=a", "[::1]:1", "198.51.100.2"); got != http.StatusTooManyRequests {
		t.Errorf("same account, new address = %d, want 429", got)
	}
	if got := hit(h, "/p?user=b", "[::1]:1", "198.51.100.1"); got != http.StatusOK {
		t.Errorf("other account = %d, want 200", got)
	}

	g := GlobalRateLimit(1, time.Minute)(ok)
	hit(g, "/x", "[::1]:1", "198.51.100.1")
	if got := hit(g, "/y", "[::1]:1", "198.51.100.1"); got != http.StatusTooManyRequests {
		t.Errorf("second request of one client = %d, want 429", got)
	}
	if got := hit(g, "/health", "[::1]:1", "198.51.100.1"); got != http.StatusOK {
		t.Errorf("health = %d, want 200", got)
	}
	hit(g, "/x", "203.0.113.9:1", "198.51.100.7")
	if got := hit(g, "/x", "203.0.113.9:1", "198.51.100.8"); got != http.StatusTooManyRequests {
		t.Errorf("public peer changing the header = %d, want 429", got)
	}
}
