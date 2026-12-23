package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimitBlocksExcessRequests(t *testing.T) {
	SetTrustedProxies(nil)
	limiter := RateLimit(2, time.Minute)
	handler := limiter(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
		req.RemoteAddr = "192.0.2.10:1234"
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200 on request %d, got %d", i+1, rec.Code)
		}
	}

	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", nil)
	req.RemoteAddr = "192.0.2.10:1234"
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on 3rd request, got %d", rec.Code)
	}
}

func TestExtractClientIPRespectsTrustedProxies(t *testing.T) {
	SetTrustedProxies(nil)
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "203.0.113.5:4321"
	req.Header.Set("X-Forwarded-For", "198.51.100.99")
	if got := extractClientIP(req); got != "203.0.113.5" {
		t.Fatalf("untrusted proxy spoof accepted: got %q, want %q", got, "203.0.113.5")
	}

	SetTrustedProxies([]string{"10.0.0.0/8"})
	t.Cleanup(func() { SetTrustedProxies(nil) })
	req2 := httptest.NewRequest(http.MethodGet, "/", nil)
	req2.RemoteAddr = "10.0.0.5:8080"
	// Spoofed leftmost IP should be ignored; rightmost non-trusted IP wins.
	req2.Header.Set("X-Forwarded-For", "1.2.3.4, 198.51.100.99, 10.0.0.5")
	if got := extractClientIP(req2); got != "198.51.100.99" {
		t.Fatalf("trusted proxy header spoofing accepted: got %q, want %q", got, "198.51.100.99")
	}
}
