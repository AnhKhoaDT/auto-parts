package catalog

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

var (
	ErrSellerUnverified = errors.New("verify the shop identity before submitting new products")
	ErrModerationStale  = errors.New("product changed since it was reviewed")
	ErrInvalidModerated = errors.New("decision must be APPROVED, or REJECTED with a reason")
)

// ModerationItem is what an admin reviews before a shop listing goes public.
type ModerationItem struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	SKU         string    `json:"sku"`
	ShopName    string    `json:"shop_name"`
	ImageURL    string    `json:"image_url"`
	VideoURL    string    `json:"video_url"`
	Description string    `json:"description"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// ModerationDecision carries the version the admin saw so later edits are never approved unseen.
type ModerationDecision struct {
	Status    string    `json:"status"`
	Reason    string    `json:"reason"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (d *ModerationDecision) validate() error {
	d.Reason = strings.TrimSpace(d.Reason)
	switch {
	case d.Status == "APPROVED":
		d.Reason = ""
		return nil
	case d.Status == "REJECTED" && d.Reason != "" && utf8.RuneCountInString(d.Reason) <= 500:
		return nil
	}
	return ErrInvalidModerated
}

// GetAnyProductByID ignores visibility so media cleanup also covers hidden listings.
func (r *pgRepo) GetAnyProductByID(ctx context.Context, id uuid.UUID) (*Product, error) {
	return r.getAdminProductByID(ctx, id)
}

func (r *pgRepo) ListPendingProducts(ctx context.Context) ([]ModerationItem, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT p.id, p.name, p.sku, COALESCE(s.shop_name, ''), COALESCE(p.image_url, ''), COALESCE(p.video_url, ''),
			COALESCE(p.description, ''), p.updated_at
		FROM products p LEFT JOIN sellers s ON s.id = p.seller_id
		WHERE p.moderation_status = 'PENDING' ORDER BY p.updated_at LIMIT 100`)
	if err != nil {
		return nil, fmt.Errorf("list pending products: %w", err)
	}
	defer rows.Close()
	items := []ModerationItem{}
	for rows.Next() {
		var it ModerationItem
		if err := rows.Scan(&it.ID, &it.Name, &it.SKU, &it.ShopName, &it.ImageURL, &it.VideoURL, &it.Description, &it.UpdatedAt); err != nil {
			return nil, fmt.Errorf("scan pending product: %w", err)
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

func (r *pgRepo) ModerateProduct(ctx context.Context, id uuid.UUID, d ModerationDecision) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE products SET moderation_status = $2, moderation_reason = $3
		WHERE id = $1 AND updated_at = $4`, id, d.Status, d.Reason, d.UpdatedAt)
	if err != nil {
		return fmt.Errorf("moderate product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrModerationStale
	}
	return nil
}

func (s *service) ListPendingProducts(ctx context.Context) ([]ModerationItem, error) {
	return s.repo.ListPendingProducts(ctx)
}

func (s *service) ModerateProduct(ctx context.Context, id uuid.UUID, d ModerationDecision) error {
	if err := d.validate(); err != nil {
		return err
	}
	if err := s.repo.ModerateProduct(ctx, id, d); err != nil {
		return err
	}
	if s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return nil
}

// SetSubmitGate lets the seller module veto new listings from a shop.
func (s *service) SetSubmitGate(gate func(context.Context, uuid.UUID) error) { s.submitGate = gate }

func (s *service) maySubmit(ctx context.Context) error {
	shop := sellerScope(ctx)
	if shop == nil || s.submitGate == nil {
		return nil
	}
	return s.submitGate(ctx, *shop)
}

// AdminListModeration returns shop listings waiting for approval.
func (h *Handler) AdminListModeration(w http.ResponseWriter, r *http.Request) {
	if !seesAllShops(r.Context()) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can moderate products")
		return
	}
	items, err := h.service.ListPendingProducts(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load moderation queue")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// AdminModerateProduct approves or rejects one shop listing.
func (h *Handler) AdminModerateProduct(w http.ResponseWriter, r *http.Request) {
	if !seesAllShops(r.Context()) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can moderate products")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	var d ModerationDecision
	if err != nil || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&d) != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "Invalid request")
		return
	}
	switch err := h.service.ModerateProduct(r.Context(), id, d); {
	case errors.Is(err, ErrInvalidModerated):
		httpx.Error(w, http.StatusBadRequest, "ERR_MODERATION_INVALID", err.Error())
	case errors.Is(err, ErrModerationStale):
		httpx.Error(w, http.StatusConflict, "ERR_MODERATION_STALE", err.Error())
	case err != nil:
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to save decision")
	default:
		httpx.JSON(w, http.StatusOK, map[string]any{"status": d.Status})
		h.logAudit(r, "PRODUCT_MODERATE", "PRODUCT", id.String(), "Moderated product: "+d.Status, nil)
	}
}
