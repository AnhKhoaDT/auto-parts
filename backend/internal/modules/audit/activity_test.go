package audit

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

// TestOwnFilterIgnoresForeignScope ensures no query parameter can widen or move the scope.
func TestOwnFilterIgnoresForeignScope(t *testing.T) {
	me, other := uuid.New(), uuid.NewString()
	f := ownFilter(me, url.Values{
		"actorId": {other}, "actor_id": {other}, "role": {"ADMIN"}, "search": {"a@b.c"},
		"entityType": {"USER"}, "limit": {"100000"}, "page": {"-3"},
	})
	if f.ActorID == nil || *f.ActorID != me {
		t.Fatalf("scope must be the session actor, got %v", f.ActorID)
	}
	if f.ActorRole != "" || f.Search != "" || f.EntityType != "" || f.Limit != 20 || f.Page != 1 {
		t.Fatalf("unexpected filter: %+v", f)
	}
}

func TestOwnEntriesHideInternalFields(t *testing.T) {
	out, err := json.Marshal(ownEntries(uuid.New(), []AuditLog{{
		ActorEmail: "x@y.z", IPAddress: "1.2.3.4", Description: "secret", Metadata: map[string]any{"k": "v"},
	}}))
	if err != nil {
		t.Fatal(err)
	}
	for _, leaked := range []string{"x@y.z", "1.2.3.4", "secret", "metadata"} {
		if strings.Contains(string(out), leaked) {
			t.Fatalf("leaked %q in %s", leaked, out)
		}
	}
}

func TestDateRange(t *testing.T) {
	from, to := dateRange("2026-12-01", "2026-12-01")
	if from == nil || to == nil || to.Sub(*from) != 24*time.Hour || from.UTC().Hour() != 17 {
		t.Fatalf("unexpected range %v %v", from, to)
	}
	if from, to = dateRange("bad", ""); from != nil || to != nil {
		t.Fatal("invalid input must not filter")
	}
}

func TestOwnActivityRequiresAuth(t *testing.T) {
	rec := httptest.NewRecorder()
	NewHandler(nil).ListOwnActivity(rec, httptest.NewRequest(http.MethodGet, "/api/v1/auth/activity", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}
}
