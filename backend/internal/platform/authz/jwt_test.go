package authz

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// TestExtractToken checks each portal reads only its own cookie, with no fallback.
func TestExtractToken(t *testing.T) {
	cases := map[string]string{
		"/api/v1/admin/settings":     "admin-jwt",
		"/api/v1/seller/products":    "seller-jwt",
		"/api/v1/sellers/me":         "web-jwt",
		"/api/v1/chat/conversations": "web-jwt",
	}
	for path, want := range cases {
		req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, path, nil)
		req.AddCookie(&http.Cookie{Name: "kv_admin_access_token", Value: "admin-jwt"})
		req.AddCookie(&http.Cookie{Name: "kv_seller_access_token", Value: "seller-jwt"})
		req.AddCookie(&http.Cookie{Name: "kv_access_token", Value: "web-jwt"})
		if got := extractToken(req); got != want {
			t.Fatalf("%s: expected %s, got %s", path, want, got)
		}
	}

	guest, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/orders/my", nil)
	guest.AddCookie(&http.Cookie{Name: "kv_admin_access_token", Value: "admin-jwt"})
	if got := extractToken(guest); got != "" {
		t.Fatalf("storefront must not borrow the admin cookie, got %s", got)
	}
}

// TestRequireAuthMiddleware verifies JWT signature verification and context attachment.
func TestRequireAuthMiddleware(t *testing.T) {
	secret := "test-secret-key-32bytes-for-jwt"
	middleware := RequireAuth(secret)

	userID := uuid.New()
	claims := jwt.MapClaims{
		"sub":   userID.String(),
		"email": "khachhang@gmail.com",
		"role":  "CUSTOMER",
		"aud":   AudienceWeb,
		"exp":   time.Now().Add(15 * time.Minute).Unix(),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, _ := token.SignedString([]byte(secret))

	req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/auth/me", nil)
	req.AddCookie(&http.Cookie{Name: "kv_access_token", Value: tokenStr})
	rec := httptest.NewRecorder()

	handler := middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		actor, err := GetActor(r.Context())
		if err != nil {
			t.Fatalf("unexpected error getting actor: %v", err)
		}
		if actor.ID != userID || actor.Role != "CUSTOMER" {
			t.Fatalf("mismatched actor in context: %+v", actor)
		}
		w.WriteHeader(http.StatusOK)
	}))

	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", rec.Code)
	}
}

// TestTokenRejectedOutsideItsPortal blocks a storefront token replayed against admin routes.
func TestTokenRejectedOutsideItsPortal(t *testing.T) {
	secret := []byte("test-secret-key-32bytes-for-jwt")
	signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"sub": uuid.NewString(), "aud": AudienceWeb, "exp": time.Now().Add(time.Minute).Unix(),
	}).SignedString(secret)
	if err != nil {
		t.Fatal(err)
	}
	if _, code, _ := parseActorFromToken(signed, secret, AudienceAdmin); code != "INVALID_TOKEN" {
		t.Fatalf("expected INVALID_TOKEN, got %q", code)
	}
}

// TestOptionalAuthStaleSession keeps guests working but never downgrades a stale session to guest.
func TestOptionalAuthStaleSession(t *testing.T) {
	handler := OptionalAuth("test-secret-key-32bytes-for-jwt")(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	for cookie, want := range map[string]int{"": http.StatusOK, "expired-or-broken": http.StatusUnauthorized} {
		req, _ := http.NewRequestWithContext(context.Background(), http.MethodPost, "/api/v1/orders", nil)
		if cookie != "" {
			req.AddCookie(&http.Cookie{Name: "kv_access_token", Value: cookie})
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("cookie %q: expected %d, got %d", cookie, want, rec.Code)
		}
	}
}
