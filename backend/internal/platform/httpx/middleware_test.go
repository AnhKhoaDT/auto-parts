package httpx

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCorsAllowedOrigins(t *testing.T) {
	tests := []struct {
		name    string
		origin  string
		allowed bool
	}{
		{"localhost", "http://localhost:3000", true},
		{"localhost custom port", "http://localhost:3001", true},
		{"loopback ip", "http://127.0.0.1:3000", true},
		{"private class C", "http://192.168.1.53:3000", true},
		{"private class A", "http://10.0.0.12:3001", true},
		{"private class B", "http://172.16.0.5:3000", true},
		{"public ip disallowed", "http://8.8.8.8:3000", false},
		{"arbitrary external domain", "http://attacker.com", false},
		{"empty origin", "", false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			allowed := isAllowedOrigin(tc.origin)
			if allowed != tc.allowed {
				t.Errorf("origin %q: expected %v, got %v", tc.origin, tc.allowed, allowed)
			}

			req := httptest.NewRequest(http.MethodGet, "/health", nil)
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			rec := httptest.NewRecorder()

			handler := Cors(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(http.StatusOK)
			}))
			handler.ServeHTTP(rec, req)

			allowOrigin := rec.Header().Get("Access-Control-Allow-Origin")
			if tc.allowed && allowOrigin != tc.origin {
				t.Errorf("expected CORS header %q, got %q", tc.origin, allowOrigin)
			}
			if !tc.allowed && allowOrigin != "" {
				t.Errorf("expected empty CORS header, got %q", allowOrigin)
			}
		})
	}
}
