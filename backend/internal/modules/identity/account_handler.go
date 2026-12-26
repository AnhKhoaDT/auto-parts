package identity

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"
)

func decodeAccount(w http.ResponseWriter, r *http.Request, in any) (authz.Actor, bool) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return actor, false
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return actor, false
	}
	return actor, true
}

func writeAccountError(w http.ResponseWriter, err error) {
	var blocked DeletionBlockedError
	switch {
	case errors.As(err, &blocked):
		httpx.Error(w, http.StatusConflict, blocked.Code, err.Error())
	// 403, not 401: a wrong password must not look like an expired session.
	case errors.Is(err, ErrWrongPassword):
		httpx.Error(w, http.StatusForbidden, "ERR_WRONG_PASSWORD", err.Error())
	case errors.Is(err, ErrAdminDeletion):
		httpx.Error(w, http.StatusForbidden, "ERR_ACCOUNT_ADMIN", err.Error())
	case errors.Is(err, ErrPhoneLocked):
		httpx.Error(w, http.StatusConflict, "ERR_PHONE_LOCKED", err.Error())
	case errors.Is(err, ErrWeakPassword):
		httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
	case errors.Is(err, ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	default:
		slog.Error("account request", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update the account")
	}
}

// ChangePassword keeps this session and ends all others.
func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	actor, ok := decodeAccount(w, r, &in)
	if !ok {
		return
	}
	audience := authz.AudienceForPath(r.URL.Path)
	tokens, err := h.svc.ChangePassword(r.Context(), actor.ID, in.CurrentPassword, in.NewPassword, audience)
	if err != nil {
		writeAccountError(w, err)
		return
	}
	h.setSessionCookies(w, audience, tokens)
	h.audit.Record(r, "AUTH_PASSWORD_CHANGE", "USER", actor.ID.String())
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// UpdateMe edits the signed-in account's name and phone.
func (h *Handler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	var in struct {
		FullName string `json:"full_name"`
		Phone    string `json:"phone"`
	}
	actor, ok := decodeAccount(w, r, &in)
	if !ok {
		return
	}
	u, err := h.svc.UpdateProfile(r.Context(), actor.ID, in.FullName, in.Phone)
	if err != nil {
		writeAccountError(w, err)
		return
	}
	h.audit.Record(r, "PROFILE_UPDATE", "USER", actor.ID.String())
	httpx.JSON(w, http.StatusOK, map[string]any{"user": u})
}

// DeleteMe anonymizes the signed-in account and ends its session.
func (h *Handler) DeleteMe(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Password string `json:"password"`
	}
	actor, ok := decodeAccount(w, r, &in)
	if !ok {
		return
	}
	if err := h.svc.DeleteAccount(r.Context(), actor.ID, in.Password); err != nil {
		writeAccountError(w, err)
		return
	}
	// No email in this entry: the account has just been anonymized.
	h.audit.Log(audit.CreateLogInput{
		ActorID: &actor.ID, ActorRole: actor.Role, Action: "ACCOUNT_DELETE", EntityType: "USER",
		EntityID: actor.ID.String(), Description: "Account deleted and anonymized", IPAddress: r.RemoteAddr,
	})
	if h.endSession(w, r, authz.AudienceWeb) {
		httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
	}
}
