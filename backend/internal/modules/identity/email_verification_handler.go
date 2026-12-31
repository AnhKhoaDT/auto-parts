package identity

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"autoparts-backend/internal/platform/httpx"
)

// VerifyEmail consumes the link from the sign-up mail.
func (h *Handler) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}
	switch err := h.svc.VerifyEmail(r.Context(), body.Token); {
	case errors.Is(err, ErrInvalidLink):
		httpx.Error(w, http.StatusBadRequest, "INVALID_LINK", err.Error())
	case err != nil:
		slog.Error("verify email", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL", "Could not verify the email")
	default:
		httpx.JSON(w, http.StatusOK, map[string]bool{"verified": true})
	}
}

// ResendVerification mails a new link to an unverified account.
func (h *Handler) ResendVerification(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}
	if err := h.svc.ResendVerification(r.Context(), body.Email); err != nil {
		slog.Error("resend verification", "error", err)
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"sent": true})
}

func writeLoginError(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrEmailNotVerified) {
		httpx.Error(w, http.StatusForbidden, "EMAIL_NOT_VERIFIED", err.Error())
		return
	}
	httpx.Error(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Incorrect email or password")
}
