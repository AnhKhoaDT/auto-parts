package seller

import (
	"context"
	"errors"
	"fmt"
	"html"
	"log/slog"
	"net/http"
	"time"

	"autoparts-backend/internal/modules/order"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
)

// FeeState is what a shop pays now and, during a notice period, what it will pay.
type FeeState struct {
	SellerID    uuid.UUID  `json:"seller_id"`
	ShopName    string     `json:"shop_name"`
	CurrentRate float64    `json:"current_rate"`
	PendingRate *float64   `json:"pending_rate,omitempty"`
	EffectiveAt *time.Time `json:"effective_at,omitempty"`

	email      string
	configured float64
	holdRate   *float64
	holdUntil  *time.Time
}

// nextHold decides the hold after a fee change: keep it, start a new notice period, or drop it.
func nextHold(before FeeState, configured float64, now time.Time, notice time.Duration) (rate *float64, until *time.Time, notify bool) {
	if configured == before.configured {
		return before.holdRate, before.holdUntil, false
	}
	if configured > before.CurrentRate && notice > 0 {
		old, at := before.CurrentRate, now.Add(notice)
		return &old, &at, true
	}
	return nil, nil, false
}

func (r *Repository) feeStates(ctx context.Context, sellerID *uuid.UUID, now time.Time) ([]FeeState, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT s.id, s.shop_name, COALESCE(u.email, ''), s.is_platform_owned, s.fee_mode, s.commission_rate, s.free_until,
			f.fee_mode, f.default_commission_rate, f.free_from, f.free_until, s.commission_hold_rate, s.commission_hold_until
		FROM sellers s CROSS JOIN platform_fee_settings f LEFT JOIN users u ON u.id = s.user_id
		WHERE f.id = 'default' AND ($1::uuid IS NULL OR s.id = $1)`, sellerID)
	if err != nil {
		return nil, fmt.Errorf("load fee states: %w", err)
	}
	defer rows.Close()
	out := []FeeState{}
	for rows.Next() {
		var st FeeState
		var p order.FeePolicy
		if err := rows.Scan(&st.SellerID, &st.ShopName, &st.email, &p.PlatformOwned, &p.SellerMode, &p.SellerRate, &p.SellerFreeUntil,
			&p.DefaultMode, &p.DefaultRate, &p.FreeFrom, &p.FreeUntil, &st.holdRate, &st.holdUntil); err != nil {
			return nil, fmt.Errorf("scan fee state: %w", err)
		}
		st.configured = order.EffectiveRate(now, p)
		st.CurrentRate = order.ChargedRate(now, p, st.holdRate, st.holdUntil)
		if st.CurrentRate < st.configured {
			rate := st.configured
			st.PendingRate, st.EffectiveAt = &rate, st.holdUntil
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

func (r *Repository) setHold(ctx context.Context, id uuid.UUID, rate *float64, until *time.Time) error {
	_, err := r.pool.Exec(ctx, `UPDATE sellers SET commission_hold_rate = $2, commission_hold_until = $3 WHERE id = $1`, id, rate, until)
	if err != nil {
		return fmt.Errorf("set commission hold: %w", err)
	}
	return nil
}

// noticePeriod is how long an admin-configured increase waits before shops pay it.
func (r *Repository) noticePeriod(ctx context.Context) (time.Duration, error) {
	var days int
	if err := r.pool.QueryRow(ctx, `SELECT fee_notice_days FROM platform_fee_settings WHERE id = 'default'`).Scan(&days); err != nil {
		return 0, fmt.Errorf("load fee notice days: %w", err)
	}
	return time.Duration(days) * 24 * time.Hour, nil
}

// ApplyFeeChange freezes current rates first, so a failure midway can never overcharge a shop.
// shortcut: a free period that is shortened to end later than today gets no notice; compare future rates if admins use that.
func (r *Repository) ApplyFeeChange(ctx context.Context, sellerID *uuid.UUID, change func() error) ([]FeeState, error) {
	now := time.Now()
	notice, err := r.noticePeriod(ctx)
	if err != nil {
		return nil, err
	}
	before, err := r.feeStates(ctx, sellerID, now)
	if err != nil {
		return nil, err
	}
	for _, st := range before {
		rate, until := st.CurrentRate, now.Add(max(notice, time.Hour))
		if err := r.setHold(ctx, st.SellerID, &rate, &until); err != nil {
			return nil, err
		}
	}
	changeErr := change()
	after, err := r.feeStates(ctx, sellerID, now)
	if err != nil {
		return nil, errors.Join(changeErr, err)
	}
	configured := map[uuid.UUID]float64{}
	for _, st := range after {
		configured[st.SellerID] = st.configured
	}
	notices := []FeeState{}
	for _, st := range before {
		rate, until, notify := nextHold(st, configured[st.SellerID], now, notice)
		if err := r.setHold(ctx, st.SellerID, rate, until); err != nil {
			return nil, errors.Join(changeErr, err)
		}
		if notify && changeErr == nil {
			next := configured[st.SellerID]
			st.PendingRate, st.EffectiveAt = &next, until
			notices = append(notices, st)
		}
	}
	return notices, changeErr
}

func (s *Service) sendFeeNotices(notices []FeeState) {
	if s.mailer == nil || !s.mailer.IsConfigured() {
		return
	}
	for _, n := range notices {
		if n.email == "" {
			continue
		}
		body := fmt.Sprintf(`<p>Xin chào,</p><p>Mức hoa hồng của gian hàng <b>%s</b> sẽ tăng từ %.2f%% lên %.2f%% từ ngày %s. Trước ngày này bạn vẫn được tính theo mức hiện tại.</p>`,
			html.EscapeString(n.ShopName), n.CurrentRate, *n.PendingRate, n.EffectiveAt.In(verificationRequiredFrom.Location()).Format("02/01/2006"))
		if err := s.mailer.SendNotification(n.email, "Thông báo thay đổi phí dịch vụ - Phụ Tùng Ô Tô KV", body); err != nil {
			slog.Warn("failed to send fee notice", "seller_id", n.SellerID, "error", err)
		}
	}
}

func (h *VerificationHandler) listFeeHolds(w http.ResponseWriter, r *http.Request) {
	states, err := h.repo.feeStates(r.Context(), nil, time.Now())
	if err != nil {
		writeError(w, err)
		return
	}
	pending := []FeeState{}
	for _, st := range states {
		if st.PendingRate != nil {
			pending = append(pending, st)
		}
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": pending})
}

func (h *VerificationHandler) ownFee(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	id, err := h.repo.LookupApprovedSellerID(r.Context(), actor.ID)
	if err != nil {
		writeError(w, err)
		return
	}
	states, err := h.repo.feeStates(r.Context(), &id, time.Now())
	if err != nil {
		writeError(w, err)
		return
	}
	if len(states) != 1 {
		writeError(w, ErrNotFound)
		return
	}
	httpx.JSON(w, http.StatusOK, states[0])
}
