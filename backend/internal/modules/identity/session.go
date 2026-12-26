package identity

import (
	"log/slog"
	"net/http"
	"time"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"
)

const refreshTTL = 30 * 24 * time.Hour

type refreshCookie struct{ name, path string }

var refreshCookies = map[string]refreshCookie{
	authz.AudienceWeb:    {"kv_refresh_token", "/api/v1/auth"},
	authz.AudienceSeller: {"kv_seller_refresh_token", "/api/v1/seller/auth"},
	authz.AudienceAdmin:  {"kv_admin_refresh_token", "/api/v1/admin/auth"},
}

func (h *Handler) cookie(name, value, path string) *http.Cookie {
	return &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     path,
		HttpOnly: true,
		Secure:   h.environment != "development",
		SameSite: http.SameSiteStrictMode,
	}
}

func (h *Handler) setSessionCookies(w http.ResponseWriter, audience string, tokens *AuthTokens) {
	// The access cookie outlives its token, so an expired one still reaches the API and triggers a refresh.
	expires := time.Now().UTC().Add(refreshTTL)
	access := h.cookie(authz.AccessCookie(audience), tokens.AccessToken, "/")
	access.Expires = expires
	http.SetCookie(w, access)

	rc := refreshCookies[audience]
	refresh := h.cookie(rc.name, tokens.RefreshToken, rc.path)
	refresh.Expires = expires
	http.SetCookie(w, refresh)
}

// startPortalSession opens a session, sets its cookies and writes the user; false means it failed.
func (h *Handler) startPortalSession(w http.ResponseWriter, r *http.Request, u *User, audience string) bool {
	tokens, err := h.svc.StartSession(r.Context(), u, audience)
	if err != nil {
		slog.Error("start session", "audience", audience, "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not sign in")
		return false
	}
	h.setSessionCookies(w, audience, tokens)
	httpx.JSON(w, http.StatusOK, map[string]any{"user": tokens.User})
	return true
}

func (h *Handler) rotateSession(w http.ResponseWriter, r *http.Request, audience string) (*AuthTokens, bool) {
	cookie, err := r.Cookie(refreshCookies[audience].name)
	if err != nil || cookie.Value == "" {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing refresh token cookie")
		return nil, false
	}
	tokens, err := h.svc.Refresh(r.Context(), cookie.Value, audience)
	if err != nil {
		// Drop the dead access cookie so the browser goes back to being a guest.
		stale := h.cookie(authz.AccessCookie(audience), "", "/")
		stale.MaxAge = -1
		http.SetCookie(w, stale)
		httpx.Error(w, http.StatusUnauthorized, "SESSION_EXPIRED", "Session expired, please login again")
		return nil, false
	}
	return tokens, true
}

// endSession clears the portal cookies and revokes the token; false means an error was written.
func (h *Handler) endSession(w http.ResponseWriter, r *http.Request, audience string) bool {
	rc := refreshCookies[audience]
	for _, c := range []*http.Cookie{h.cookie(authz.AccessCookie(audience), "", "/"), h.cookie(rc.name, "", rc.path)} {
		c.MaxAge = -1
		http.SetCookie(w, c)
	}
	cookie, err := r.Cookie(rc.name)
	if err != nil || cookie.Value == "" {
		return true
	}
	u, err := h.svc.Logout(r.Context(), cookie.Value)
	if err != nil {
		slog.Error("revoke session", "audience", audience, "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not end the session")
		return false
	}
	if u != nil {
		h.auditLogout(r, u, audience)
	}
	return true
}

func (h *Handler) auditLogout(r *http.Request, u *User, audience string) {
	action, role := "AUTH_LOGOUT", string(u.Role)
	switch audience {
	case authz.AudienceSeller:
		action, role = "AUTH_SELLER_LOGOUT", string(RoleSeller)
	case authz.AudienceAdmin:
		action = "AUTH_ADMIN_LOGOUT"
	}
	h.audit.Log(audit.CreateLogInput{
		ActorID: &u.ID, ActorEmail: u.Email, ActorRole: role, Action: action, EntityType: "USER",
		EntityID: u.ID.String(), Description: action + " " + u.Email, IPAddress: r.RemoteAddr,
	})
}
