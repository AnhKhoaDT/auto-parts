package community

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

// TestForumSwitch checks every public route is refused while the forum is off.
func TestForumSwitch(t *testing.T) {
	h := NewHandler(nil, nil)
	open := false
	h.SetForumEnabled(func(context.Context) (bool, error) { return open, nil })
	pass := func(next http.Handler) http.Handler { return next }
	r := chi.NewRouter()
	h.RegisterRoutes(r, pass, pass)
	h.RegisterMemberRoutes(r, pass, func(http.ResponseWriter, *http.Request) {})
	seller := chi.NewRouter()
	h.RegisterSellerRoutes(seller)

	for _, c := range []struct {
		router       http.Handler
		method, path string
	}{
		{r, "GET", "/posts"}, {r, "GET", "/posts/a"}, {r, "POST", "/posts/a/like"}, {r, "POST", "/comments/a/like"},
		{r, "POST", "/posts/a/comments"}, {r, "POST", "/posts"}, {r, "POST", "/posts/upload"}, {r, "GET", "/posts/mine"},
		{seller, "GET", "/posts"}, {seller, "POST", "/posts"},
	} {
		rec := httptest.NewRecorder()
		c.router.ServeHTTP(rec, httptest.NewRequest(c.method, c.path, nil))
		if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "ERR_FORUM_DISABLED") {
			t.Errorf("%s %s: %d %s", c.method, c.path, rec.Code, rec.Body)
		}
	}

	open = true
	reached := false
	h.whenForumOpen(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached = true })).
		ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/posts", nil))
	if !reached {
		t.Fatal("an open forum must let requests through")
	}
}
