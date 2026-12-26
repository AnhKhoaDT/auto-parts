package seller

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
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

// UpdateProfile saves the shop; a payout account change needs the owner's password and is audited.
func (s *Service) UpdateProfile(ctx context.Context, actor authz.Actor, sellerID uuid.UUID, in ProfileUpdate, ip string) error {
	if err := validateApplyInput(&in.ApplySellerInput); err != nil {
		return err
	}
	current, err := s.repo.GetByUserID(ctx, actor.ID)
	if err != nil {
		return fmt.Errorf("load shop: %w", err)
	}
	bankChanged := current.BankCode != in.BankCode || current.BankName != in.BankName ||
		current.BankAccountNumber != in.BankAccountNumber || current.BankAccountName != in.BankAccountName
	if bankChanged {
		_, hash, err := s.repo.ActiveCredentials(ctx, actor.Email)
		if err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.CurrentPassword)) != nil {
			return ErrWrongPassword
		}
	}
	if err := s.repo.UpdateProfile(ctx, sellerID, in.ApplySellerInput); err != nil {
		return err
	}
	if bankChanged && s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "SELLER_BANK_UPDATE", EntityType: "SELLER", EntityID: sellerID.String(),
			Description: "Shop changed its payout account", IPAddress: ip, Status: "SUCCESS",
			Metadata: map[string]any{"bank_code": in.BankCode, "account_suffix": lastFour(in.BankAccountNumber)},
		})
	}
	return nil
}

func lastFour(account string) string {
	return account[max(0, len(account)-4):]
}

// ProfileUpdate is the shop form plus the password that guards payout changes.
type ProfileUpdate struct {
	ApplySellerInput
	CurrentPassword string `json:"current_password"`
}

// UpdateProfile lets an approved shop edit itself; approval state and fees are not accepted here.
func (h *Handler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in ProfileUpdate
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	if err := h.service.UpdateProfile(r.Context(), actor, sellerID, in, r.RemoteAddr); err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "SELLER_PROFILE_UPDATE", "SELLER", sellerID.String())
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
