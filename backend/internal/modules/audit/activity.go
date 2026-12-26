package audit

import (
	"net/http"
	"net/url"
	"strconv"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// OwnEntry is what a non-admin sees of their history: no IP, email, description or metadata.
type OwnEntry struct {
	ID         uuid.UUID `json:"id"`
	Action     string    `json:"action"`
	EntityType string    `json:"entityType"`
	EntityID   string    `json:"entityId"`
	Status     string    `json:"status"`
	CreatedAt  time.Time `json:"createdAt"`
	ByAdmin    bool      `json:"byAdmin,omitempty"`
}

// Record logs a successful action by the request's actor, or by a guest.
func (s *Service) Record(r *http.Request, action, entityType, entityID string) {
	in := CreateLogInput{
		ActorRole: "GUEST", Action: action, EntityType: entityType, EntityID: entityID,
		Description: action + " " + entityID, IPAddress: r.RemoteAddr,
	}
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		in.ActorID, in.ActorEmail, in.ActorRole = &actor.ID, actor.Email, actor.Role
	}
	s.Log(in)
}

// RegisterOwnRoute mounts the signed-in account's own history at path.
func (h *Handler) RegisterOwnRoute(r chi.Router, path string, authMiddleware func(http.Handler) http.Handler) {
	r.With(authMiddleware).Get(path, h.ListOwnActivity)
}

// ListOwnActivity returns only the rows written by the authenticated account.
func (h *Handler) ListOwnActivity(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	res, err := h.svc.List(r.Context(), ownFilter(actor.ID, r.URL.Query()))
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not retrieve activity")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"items": ownEntries(actor.ID, res.Items), "total": res.Total, "page": res.Page,
		"limit": res.Limit, "totalPages": res.TotalPages,
	})
}

// ownFilter takes the actor from the session; the query can only narrow by action, date and page.
func ownFilter(actorID uuid.UUID, q url.Values) ListFilter {
	page, _ := strconv.Atoi(q.Get("page"))
	f := ListFilter{ActorID: &actorID, Action: q.Get("action"), Page: max(page, 1), Limit: 20}
	f.From, f.To = dateRange(q.Get("from"), q.Get("to"))
	return f
}

// ownEntries flags rows someone else wrote about this account, without saying who.
func ownEntries(me uuid.UUID, logs []AuditLog) []OwnEntry {
	items := make([]OwnEntry, len(logs))
	for i, l := range logs {
		items[i] = OwnEntry{
			ID: l.ID, Action: l.Action, EntityType: l.EntityType, EntityID: l.EntityID,
			Status: l.Status, CreatedAt: l.CreatedAt, ByAdmin: l.ActorID != nil && *l.ActorID != me,
		}
	}
	return items
}

// Days are Vietnam calendar days; the upper bound is the start of the day after "to".
var vietnam = time.FixedZone("ICT", 7*60*60)

func dateRange(from, to string) (*time.Time, *time.Time) {
	day := func(s string, add int) *time.Time {
		t, err := time.ParseInLocation(time.DateOnly, s, vietnam)
		if err != nil {
			return nil
		}
		t = t.AddDate(0, 0, add)
		return &t
	}
	return day(from, 0), day(to, 1)
}
