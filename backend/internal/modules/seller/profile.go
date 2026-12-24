package seller

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
)

// UpdateProfile saves the shop's own contact and payout details.
func (r *Repository) UpdateProfile(ctx context.Context, sellerID uuid.UUID, in ApplySellerInput) error {
	supportsCOD := in.SupportsCOD == nil || *in.SupportsCOD
	if _, err := r.pool.Exec(ctx, `
		UPDATE sellers SET shop_name = $2, phone = $3, address = $4, province = $5, logo_url = $6, description = $7,
			bank_code = $8, bank_name = $9, bank_account_number = $10, bank_account_name = $11, supports_cod = $12, updated_at = NOW()
		WHERE id = $1`,
		sellerID, in.ShopName, in.Phone, in.Address, in.Province, in.LogoURL, in.Description,
		in.BankCode, in.BankName, in.BankAccountNumber, in.BankAccountName, supportsCOD); err != nil {
		return fmt.Errorf("update shop profile: %w", err)
	}
	return nil
}

func (s *Service) UpdateProfile(ctx context.Context, sellerID uuid.UUID, in ApplySellerInput) error {
	if err := validateApplyInput(&in); err != nil {
		return err
	}
	return s.repo.UpdateProfile(ctx, sellerID, in)
}

// UpdateProfile lets an approved shop edit itself; approval state and fees are not accepted here.
func (h *Handler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	var in ApplySellerInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	if err := h.service.UpdateProfile(r.Context(), sellerID, in); err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
