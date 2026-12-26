package authz

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

func TestRequireActivation(t *testing.T) {
	var on, activated bool
	var switchErr error
	gate := RequireActivation(
		func(context.Context) (bool, error) { return on, switchErr },
		func(context.Context, uuid.UUID) (bool, error) { return activated, nil },
	)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))

	status := func(method, path, role string) int {
		req := httptest.NewRequest(method, path, nil)
		if role != "" {
			req = req.WithContext(context.WithValue(req.Context(), contextKey{}, Actor{ID: uuid.New(), Role: role}))
		}
		rec := httptest.NewRecorder()
		gate.ServeHTTP(rec, req)
		return rec.Code
	}
	check := func(name, method, path, role string, want int) {
		if got := status(method, path, role); got != want {
			t.Errorf("%s: got %d want %d", name, got, want)
		}
	}

	check("switch off", "POST", "/api/v1/orders", "CUSTOMER", 200)
	on = true
	for _, role := range []string{"CUSTOMER", "GARAGE", "SELLER"} {
		check("blocked "+role, "POST", "/api/v1/orders", role, 403)
	}
	check("seller write", "PUT", "/api/v1/seller/profile", "SELLER", 403)
	check("read", "GET", "/api/v1/orders/my", "CUSTOMER", 200)
	check("guest", "POST", "/api/v1/orders", "", 200)
	check("admin", "POST", "/api/v1/admin/users", "ADMIN", 200)
	check("phone code", "POST", "/api/v1/auth/phone/request-code", "CUSTOMER", 200)
	check("seller phone verify", "POST", "/api/v1/seller/auth/phone/verify", "SELLER", 200)
	check("delete account", "DELETE", "/api/v1/auth/me", "CUSTOMER", 200)

	activated = true
	check("activated", "POST", "/api/v1/orders", "CUSTOMER", 200)
	activated, switchErr = false, errors.New("down")
	check("unreadable switch", "POST", "/api/v1/orders", "CUSTOMER", 200)
}
