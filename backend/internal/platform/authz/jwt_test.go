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

// TestExtractToken verifies namespaced cookie priority between admin and customer portals.
func TestExtractToken(t *testing.T) {
	adminReq, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/admin/settings", nil)
	adminReq.AddCookie(&http.Cookie{Name: "kv_admin_access_token", Value: "admin-jwt-token"})
	adminReq.AddCookie(&http.Cookie{Name: "kv_access_token", Value: "customer-jwt-token"})

	extractedAdmin := extractToken(adminReq)
	if extractedAdmin != "admin-jwt-token" {
		t.Fatalf("expected admin token on admin route, got %s", extractedAdmin)
	}

	webReq, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/products", nil)
	webReq.AddCookie(&http.Cookie{Name: "kv_admin_access_token", Value: "admin-jwt-token"})
	webReq.AddCookie(&http.Cookie{Name: "kv_access_token", Value: "customer-jwt-token"})

	extractedWeb := extractToken(webReq)
	if extractedWeb != "customer-jwt-token" {
		t.Fatalf("expected customer token on web route, got %s", extractedWeb)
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
