package httpx

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRequireFeature(t *testing.T) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {})
	for name, tc := range map[string]struct {
		open bool
		err  error
		want int
	}{
		"on":         {open: true, want: http.StatusOK},
		"off":        {want: http.StatusForbidden},
		"unreadable": {open: true, err: errors.New("db down"), want: http.StatusForbidden},
	} {
		rec := httptest.NewRecorder()
		gate := RequireFeature(func(context.Context) (bool, error) { return tc.open, tc.err })
		gate(ok).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
		if rec.Code != tc.want {
			t.Errorf("%s: got %d, want %d", name, rec.Code, tc.want)
		}
	}
}
