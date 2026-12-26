package seller

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// ErrStatementNotPayable means the statement is missing, already paid, or its month is still open.
var ErrStatementNotPayable = errors.New("statement is not payable")

var billingZone = time.FixedZone("Asia/Ho_Chi_Minh", 7*3600)

// FeeStatement is what one shop owes the platform for one month.
type FeeStatement struct {
	ID          uuid.UUID  `json:"id"`
	SellerID    uuid.UUID  `json:"seller_id"`
	ShopName    string     `json:"shop_name"`
	Month       string     `json:"month"`
	OrderCount  int        `json:"order_count"`
	GrossAmount int64      `json:"gross_amount"`
	Commission  int64      `json:"commission"`
	MonthlyFee  int64      `json:"monthly_fee"`
	Total       int64      `json:"total"`
	Status      string     `json:"status"`
	PaidAt      *time.Time `json:"paid_at,omitempty"`
}

type monthlyPolicy struct {
	mode, defaultMode string
	fee, defaultFee   int64
	freeUntil         *time.Time
}

// monthlyFeeDue is the flat fee for the month starting at start; a free period covering that day waives it.
func monthlyFeeDue(start time.Time, p monthlyPolicy) int64 {
	if p.freeUntil != nil && start.Before(*p.freeUntil) {
		return 0
	}
	switch {
	case p.mode == "MONTHLY_FIXED":
		return p.fee
	case p.mode == "DEFAULT" && p.defaultMode == "MONTHLY_FIXED":
		return p.defaultFee
	}
	return 0
}

func parseMonth(month string) (time.Time, error) {
	start, err := time.ParseInLocation("2006-01", month, billingZone)
	if err != nil {
		return time.Time{}, fmt.Errorf("%w: month must be YYYY-MM", ErrInvalidInput)
	}
	return start, nil
}

// GenerateStatements creates or refreshes unpaid statements for shops with completed orders in the month.
func (r *Repository) GenerateStatements(ctx context.Context, month string, start time.Time) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin statements tx: %w", err)
	}
	defer tx.Rollback(ctx)

	rows, err := tx.Query(ctx, `
		SELECT s.id, s.fee_mode, s.monthly_fee, s.free_until, f.fee_mode, f.default_monthly_fee,
			COUNT(*), COALESCE(SUM(o.total_amount + o.platform_subsidy), 0), COALESCE(SUM(o.commission_amount), 0)
		FROM sellers s
		CROSS JOIN platform_fee_settings f
		JOIN orders o ON o.seller_id = s.id AND o.status = 'HOAN_THANH'
		JOIN LATERAL (SELECT MIN(created_at) AS done_at FROM order_status_history
			WHERE order_id = o.id AND status = 'HOAN_THANH') h ON h.done_at >= $1 AND h.done_at < $2
		WHERE f.id = 'default' AND NOT s.is_platform_owned
		GROUP BY s.id, f.id`, start, start.AddDate(0, 1, 0))
	if err != nil {
		return fmt.Errorf("load monthly orders: %w", err)
	}
	var found []FeeStatement
	for rows.Next() {
		var st FeeStatement
		var p monthlyPolicy
		if err := rows.Scan(&st.SellerID, &p.mode, &p.fee, &p.freeUntil, &p.defaultMode, &p.defaultFee,
			&st.OrderCount, &st.GrossAmount, &st.Commission); err != nil {
			rows.Close()
			return fmt.Errorf("scan monthly orders: %w", err)
		}
		st.MonthlyFee = monthlyFeeDue(start, p)
		found = append(found, st)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return fmt.Errorf("read monthly orders: %w", err)
	}

	for _, st := range found {
		id, err := uuid.NewV7()
		if err != nil {
			return fmt.Errorf("new statement id: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO seller_fee_statements (id, seller_id, month_key, order_count, gross_amount, commission, monthly_fee)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			ON CONFLICT (seller_id, month_key) DO UPDATE SET order_count = EXCLUDED.order_count,
				gross_amount = EXCLUDED.gross_amount, commission = EXCLUDED.commission, monthly_fee = EXCLUDED.monthly_fee
			WHERE seller_fee_statements.status = 'UNPAID'`,
			id, st.SellerID, month, st.OrderCount, st.GrossAmount, st.Commission, st.MonthlyFee); err != nil {
			return fmt.Errorf("save statement: %w", err)
		}
	}
	return tx.Commit(ctx)
}

// ListStatements returns statements filtered by month and, for the seller center, by shop.
func (r *Repository) ListStatements(ctx context.Context, month string, sellerID *uuid.UUID) ([]FeeStatement, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT t.id, t.seller_id, s.shop_name, t.month_key, t.order_count, t.gross_amount, t.commission, t.monthly_fee, t.status, t.paid_at
		FROM seller_fee_statements t JOIN sellers s ON s.id = t.seller_id
		WHERE ($1 = '' OR t.month_key = $1) AND ($2::uuid IS NULL OR t.seller_id = $2)
		ORDER BY t.month_key DESC, s.shop_name LIMIT 500`, month, sellerID)
	if err != nil {
		return nil, fmt.Errorf("list statements: %w", err)
	}
	defer rows.Close()
	out := []FeeStatement{}
	for rows.Next() {
		var st FeeStatement
		if err := rows.Scan(&st.ID, &st.SellerID, &st.ShopName, &st.Month, &st.OrderCount, &st.GrossAmount,
			&st.Commission, &st.MonthlyFee, &st.Status, &st.PaidAt); err != nil {
			return nil, fmt.Errorf("scan statement: %w", err)
		}
		st.Total = st.Commission + st.MonthlyFee
		out = append(out, st)
	}
	return out, rows.Err()
}

// MarkStatementPaid confirms payment once the month has closed, so later orders are never left unbilled.
func (r *Repository) MarkStatementPaid(ctx context.Context, id, adminID uuid.UUID, currentMonth string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE seller_fee_statements SET status = 'PAID', paid_at = now(), confirmed_by = $2
		WHERE id = $1 AND status = 'UNPAID' AND month_key < $3`, id, adminID, currentMonth)
	if err != nil {
		return fmt.Errorf("mark statement paid: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrStatementNotPayable
	}
	return nil
}

func (h *Handler) listStatements(w http.ResponseWriter, r *http.Request) {
	h.writeStatements(w, r, r.URL.Query().Get("month"), nil)
}

func (h *Handler) listOwnStatements(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	h.writeStatements(w, r, "", &sellerID)
}

func (h *Handler) writeStatements(w http.ResponseWriter, r *http.Request, month string, sellerID *uuid.UUID) {
	items, err := h.service.repo.ListStatements(r.Context(), month, sellerID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) generateStatements(w http.ResponseWriter, r *http.Request) {
	month := r.URL.Query().Get("month")
	start, err := parseMonth(month)
	if err == nil {
		err = h.service.repo.GenerateStatements(r.Context(), month, start)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "FEE_STATEMENTS_GENERATE", "SYSTEM", month)
	h.writeStatements(w, r, month, nil)
}

func (h *Handler) markStatementPaid(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid statement id")
		return
	}
	err = h.service.repo.MarkStatementPaid(r.Context(), id, actor.ID, time.Now().In(billingZone).Format("2006-01"))
	if errors.Is(err, ErrStatementNotPayable) {
		httpx.Error(w, http.StatusConflict, "ERR_STATEMENT_NOT_PAYABLE", err.Error())
		return
	}
	if err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "FEE_STATEMENT_PAID", "SYSTEM", id.String())
	httpx.JSON(w, http.StatusOK, map[string]bool{"paid": true})
}
