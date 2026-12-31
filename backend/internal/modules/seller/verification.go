package seller

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var ErrUnverified = errors.New("verify the shop identity before submitting new products")

// verificationRequiredFrom is when the legal identification duty starts (00:00 Vietnam time).
var verificationRequiredFrom = time.Date(2027, 1, 1, 0, 0, 0, 0, time.FixedZone("ICT", 7*3600))

// Verification is the seller's legal identity; only the owner and admins may read it.
type Verification struct {
	LegalType string `json:"legal_type"`
	LegalName string `json:"legal_name"`
	IDNumber  string `json:"id_number"`
	TaxCode   string `json:"tax_code"`
	Address   string `json:"address"`
	Status    string `json:"status"`
	Reason    string `json:"reason"`
	Required  bool   `json:"required"`
}

var (
	citizenID = regexp.MustCompile(`^\d{12}$`)
	regNumber = regexp.MustCompile(`^[0-9A-Za-z./-]{5,20}$`)
	taxCode   = regexp.MustCompile(`^(\d{10}(-\d{3})?|\d{12})$`)
)

func (v *Verification) validate() error {
	for _, f := range []*string{&v.LegalType, &v.LegalName, &v.IDNumber, &v.TaxCode, &v.Address} {
		*f = strings.TrimSpace(*f)
	}
	idRule := regNumber
	switch v.LegalType {
	case "INDIVIDUAL":
		idRule = citizenID
	case "HOUSEHOLD", "COMPANY":
	default:
		return fmt.Errorf("%w: invalid legal type", ErrInvalidInput)
	}
	if v.LegalName == "" || utf8.RuneCountInString(v.LegalName) > 255 || v.Address == "" || utf8.RuneCountInString(v.Address) > 500 ||
		!idRule.MatchString(v.IDNumber) || !taxCode.MatchString(v.TaxCode) {
		return fmt.Errorf("%w: check legal name, identifiers and address", ErrInvalidInput)
	}
	return nil
}

func submissionBlocked(required, platformOwned bool, status string, now time.Time) bool {
	return required && !platformOwned && status != "VERIFIED" && !now.Before(verificationRequiredFrom)
}

func (r *Repository) SubmissionState(ctx context.Context, sellerID uuid.UUID) (required, platform bool, status string, err error) {
	err = r.pool.QueryRow(ctx, `
		SELECT f.require_seller_verification, s.is_platform_owned, s.verification_status
		FROM sellers s CROSS JOIN platform_fee_settings f WHERE s.id = $1 AND f.id = 'default'`, sellerID).
		Scan(&required, &platform, &status)
	if err != nil {
		err = fmt.Errorf("read submission state: %w", err)
	}
	return required, platform, status, err
}

// CanSubmitProducts rejects new listings from unverified shops once the legal date has passed.
func (s *Service) CanSubmitProducts(ctx context.Context, sellerID uuid.UUID) error {
	required, platform, status, err := s.repo.SubmissionState(ctx, sellerID)
	if err != nil {
		return err
	}
	if submissionBlocked(required, platform, status, time.Now()) {
		return ErrUnverified
	}
	return nil
}

func (r *Repository) getVerification(ctx context.Context, column string, id uuid.UUID) (uuid.UUID, *Verification, error) {
	var sellerID uuid.UUID
	var v Verification
	// column is one of two constants chosen by the callers below, never user input.
	err := r.pool.QueryRow(ctx, `
		SELECT s.id, s.legal_type, s.legal_name, s.legal_id_number, s.legal_tax_code, s.legal_address,
			s.verification_status, s.verification_reason, f.require_seller_verification
		FROM sellers s CROSS JOIN platform_fee_settings f WHERE f.id = 'default' AND s.`+column+` = $1`, id).
		Scan(&sellerID, &v.LegalType, &v.LegalName, &v.IDNumber, &v.TaxCode, &v.Address, &v.Status, &v.Reason, &v.Required)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil, ErrNotFound
	}
	if err != nil {
		return uuid.Nil, nil, fmt.Errorf("get verification: %w", err)
	}
	return sellerID, &v, nil
}

// columns are the insert values for a new shop; no identity means nothing to review yet.
func (v *Verification) columns() (legalType, name, idNumber, tax, address, status string) {
	if v == nil {
		return "", "", "", "", "", "UNSUBMITTED"
	}
	return v.LegalType, v.LegalName, v.IDNumber, v.TaxCode, v.Address, "PENDING"
}

// VerificationHandler serves identity submission and review; it never logs identifiers.
type VerificationHandler struct{ repo *Repository }

// NewVerificationHandler builds the identity verification endpoints.
func NewVerificationHandler(repo *Repository) *VerificationHandler {
	return &VerificationHandler{repo: repo}
}

// RegisterOwnerRoutes is open to any signed-in shop owner, approved or not.
func (h *VerificationHandler) RegisterOwnerRoutes(r chi.Router, auth func(http.Handler) http.Handler) {
	r.With(auth).Get("/seller/verification", h.getOwn)
	r.With(auth).Get("/seller/fee", h.ownFee)
	r.With(auth, httpx.RateLimit(10, time.Minute)).Put("/seller/verification", h.submit)
}

// RegisterAdminRoutes mounts the review endpoints.
func (h *VerificationHandler) RegisterAdminRoutes(r chi.Router, auth func(http.Handler) http.Handler) {
	r.Group(func(a chi.Router) {
		a.Use(auth, authz.RequireRole("ADMIN"))
		a.Get("/sellers/fee-holds", h.listFeeHolds)
		a.Get("/sellers/{id}/verification", h.getAdmin)
		a.Patch("/sellers/{id}/verification", h.decide)
		a.Put("/sellers/verification-policy", h.setPolicy)
		a.Get("/sellers/verification-policy", h.getPolicy)
	})
}

func (h *VerificationHandler) getOwn(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	_, v, err := h.repo.getVerification(r.Context(), "user_id", actor.ID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, v)
}

func (h *VerificationHandler) submit(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var v Verification
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&v); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	if err := v.validate(); err != nil {
		writeError(w, err)
		return
	}
	tag, err := h.repo.pool.Exec(r.Context(), `
		UPDATE sellers SET legal_type = $2, legal_name = $3, legal_id_number = $4, legal_tax_code = $5, legal_address = $6,
			verification_status = 'PENDING', verification_reason = '', updated_at = NOW()
		WHERE user_id = $1`, actor.ID, v.LegalType, v.LegalName, v.IDNumber, v.TaxCode, v.Address)
	if err != nil {
		writeError(w, fmt.Errorf("submit verification: %w", err))
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, ErrNotFound)
		return
	}
	h.getOwn(w, r)
}

func (h *VerificationHandler) getAdmin(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid seller id")
		return
	}
	_, v, err := h.repo.getVerification(r.Context(), "id", id)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, v)
}

func (h *VerificationHandler) decide(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	var in struct{ Status, Reason string }
	if err != nil || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in) != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid request")
		return
	}
	in.Reason = strings.TrimSpace(in.Reason)
	if in.Status != "VERIFIED" && (in.Status != "REJECTED" || in.Reason == "" || utf8.RuneCountInString(in.Reason) > 500) {
		writeError(w, fmt.Errorf("%w: rejecting needs a reason", ErrInvalidInput))
		return
	}
	tag, err := h.repo.pool.Exec(r.Context(), `
		UPDATE sellers SET verification_status = $2, verification_reason = $3, updated_at = NOW()
		WHERE id = $1 AND verification_status <> 'UNSUBMITTED'`, id, in.Status, in.Reason)
	if err != nil {
		writeError(w, fmt.Errorf("decide verification: %w", err))
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, ErrNotFound)
		return
	}
	h.getAdmin(w, r)
}

type verificationPolicy struct {
	Required      bool `json:"required"`
	FeeNoticeDays int  `json:"fee_notice_days"`
}

func (h *VerificationHandler) getPolicy(w http.ResponseWriter, r *http.Request) {
	var p verificationPolicy
	if err := h.repo.pool.QueryRow(r.Context(), `SELECT require_seller_verification, fee_notice_days FROM platform_fee_settings WHERE id = 'default'`).Scan(&p.Required, &p.FeeNoticeDays); err != nil {
		writeError(w, fmt.Errorf("get verification policy: %w", err))
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}

func (h *VerificationHandler) setPolicy(w http.ResponseWriter, r *http.Request) {
	var p verificationPolicy
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&p); err != nil || p.FeeNoticeDays < 0 || p.FeeNoticeDays > 365 {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	if _, err := h.repo.pool.Exec(r.Context(), `UPDATE platform_fee_settings SET require_seller_verification = $1, fee_notice_days = $2 WHERE id = 'default'`, p.Required, p.FeeNoticeDays); err != nil {
		writeError(w, fmt.Errorf("set verification policy: %w", err))
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}
