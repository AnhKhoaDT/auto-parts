package authz

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

func TestRequireLiveAccount(t *testing.T) {
	cases := []struct {
		token, stored string
		active        bool
		want          int
	}{
		{"ADMIN", "ADMIN", true, 200},
		{"ADMIN", "CUSTOMER", true, 401},
		{"CUSTOMER", "CUSTOMER", false, 401},
		{"SELLER", "CUSTOMER", true, 200},
	}
	for _, c := range cases {
		h := RequireLiveAccount(func(context.Context, uuid.UUID) (string, bool, error) { return c.stored, c.active, nil })(
			http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {}))
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req = req.WithContext(context.WithValue(req.Context(), contextKey{}, Actor{Role: c.token}))
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != c.want {
			t.Errorf("%+v: got %d", c, rec.Code)
		}
	}
}
