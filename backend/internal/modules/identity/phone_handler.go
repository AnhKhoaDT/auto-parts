package identity

import (
	"errors"
	"net/http"
	"time"

	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
)

func writePhoneError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrInvalidPhone):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_PHONE", err.Error())
	case errors.Is(err, ErrInvalidCode):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_OTP", err.Error())
	case errors.Is(err, ErrCodeCooldown):
		httpx.Error(w, http.StatusTooManyRequests, "ERR_OTP_COOLDOWN", err.Error())
	case errors.Is(err, ErrCodeDailyLimit):
		httpx.Error(w, http.StatusTooManyRequests, "ERR_OTP_DAILY_LIMIT", err.Error())
	case errors.Is(err, ErrSMSUnavailable):
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_SMS_UNAVAILABLE", err.Error())
	default:
		writeAccountError(w, err)
	}
}

// RequestPhoneCode texts a verification code to the number the user entered.
func (h *Handler) RequestPhoneCode(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Phone string `json:"phone"`
	}
	actor, ok := decodeAccount(w, r, &in)
	if !ok {
		return
	}
	devCode, err := h.svc.RequestPhoneCode(r.Context(), actor.ID, in.Phone, h.environment == "development")
	if err != nil {
		writePhoneError(w, err)
		return
	}
	h.audit.Record(r, "PHONE_CODE_REQUEST", "USER", actor.ID.String())
	res := map[string]any{"sent": true}
	if devCode != "" {
		res["dev_otp"] = devCode
	}
	httpx.JSON(w, http.StatusOK, res)
}

// VerifyPhone confirms the code and marks the phone as verified.
func (h *Handler) VerifyPhone(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Phone string `json:"phone"`
		Code  string `json:"code"`
	}
	actor, ok := decodeAccount(w, r, &in)
	if !ok {
		return
	}
	if err := h.svc.VerifyPhone(r.Context(), actor.ID, in.Phone, in.Code); err != nil {
		writePhoneError(w, err)
		return
	}
	h.audit.Record(r, "PHONE_VERIFY", "USER", actor.ID.String())
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "verified"})
}

func (h *Handler) phoneRoutes(r chi.Router) {
	r.With(httpx.RateLimit(5, time.Minute)).Post("/phone/request-code", h.RequestPhoneCode)
	r.With(httpx.RateLimit(10, time.Minute)).Post("/phone/verify", h.VerifyPhone)
}
