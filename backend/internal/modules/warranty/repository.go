package warranty

import (
	"autoparts-backend/internal/platform/authz"
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrWarrantyNotFound = errors.New("warranty not found")
	ErrClaimNotFound    = errors.New("warranty claim not found")
	ErrClaimAlreadyOpen = errors.New("warranty already has an open RMA claim")
)

// Repository handles PostgreSQL operations for electronic warranties.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a warranty Repository backed by pgxpool.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

const warrantySelectCols = `
	id, warranty_code, order_id, order_item_id, order_code, user_id, product_id,
	part_name, oem_number, brand_name, COALESCE(quantity, 1) AS quantity, warranty_months,
	CASE
		WHEN status = 'ACTIVE' AND expires_at IS NOT NULL AND expires_at < NOW() THEN 'EXPIRED'
		ELSE status
	END AS status,
	vehicle_model, license_plate, vin, odometer_km, installed_garage,
	activated_at, expires_at, created_at, updated_at
`

func scanWarranty(scan func(dest ...any) error) (Warranty, error) {
	var w Warranty
	err := scan(
		&w.ID, &w.WarrantyCode, &w.OrderID, &w.OrderItemID, &w.OrderCode, &w.UserID, &w.ProductID,
		&w.PartName, &w.OEMNumber, &w.BrandName, &w.Quantity, &w.WarrantyMonths, &w.Status,
		&w.VehicleModel, &w.LicensePlate, &w.VIN, &w.OdometerKM, &w.InstalledGarage,
		&w.ActivatedAt, &w.ExpiresAt, &w.CreatedAt, &w.UpdatedAt,
	)
	return w, err
}

// CreateForOrder generates ACTIVE warranty records with computed expiration for every item in an order.
func (r *Repository) CreateForOrder(ctx context.Context, orderID uuid.UUID) error {
	query := `
		INSERT INTO warranties (
			warranty_code, order_id, order_item_id, order_code, user_id, product_id,
			part_name, oem_number, brand_name, quantity, warranty_months, status,
			activated_at, expires_at, created_at, updated_at
		)
		SELECT
			'KV-WAR-' || TO_CHAR(o.created_at, 'YYYY') || '-' || UPPER(SUBSTRING(REPLACE(oi.id::TEXT, '-', ''), 1, 6)),
			o.id,
			oi.id,
			o.order_code,
			o.user_id,
			oi.product_id,
			oi.product_name,
			COALESCE(oi.oem_number, ''),
			COALESCE(pt.brand_name, b.name, 'Phụ tùng Ô tô KV'),
			GREATEST(1, oi.quantity),
			COALESCE(NULLIF(pt.warranty_months, 0), NULLIF(p.warranty_months, 0), 12),
			'ACTIVE',
			NOW(),
			NOW() + make_interval(months => COALESCE(NULLIF(pt.warranty_months, 0), NULLIF(p.warranty_months, 0), 12)),
			NOW(),
			NOW()
		FROM order_items oi
		JOIN orders o ON o.id = oi.order_id
		LEFT JOIN products p ON p.id = oi.product_id
		LEFT JOIN brands b ON b.id = p.brand_id
		LEFT JOIN product_tiers pt ON pt.id = oi.tier_id
		WHERE o.id = $1
		ON CONFLICT (warranty_code) DO NOTHING
	`
	if _, err := r.pool.Exec(ctx, query, orderID); err != nil {
		return fmt.Errorf("create warranties for order: %w", err)
	}
	return nil
}

// Lookup finds warranty records matching either a warranty code or an order code.
func (r *Repository) Lookup(ctx context.Context, code string) ([]Warranty, error) {
	clean := strings.TrimPrefix(strings.TrimSpace(code), "#")
	if clean == "" {
		return []Warranty{}, nil
	}
	query := `
		SELECT ` + warrantySelectCols + `
		FROM warranties
		WHERE LOWER(warranty_code) = LOWER($1) OR LOWER(order_code) = LOWER($1)
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, clean)
	if err != nil {
		return nil, fmt.Errorf("lookup warranties: %w", err)
	}
	defer rows.Close()

	list := make([]Warranty, 0)
	for rows.Next() {
		w, err := scanWarranty(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan warranty: %w", err)
		}
		list = append(list, w)
	}
	return list, nil
}

// ListByUser returns all warranty records associated with the authenticated user's orders.
func (r *Repository) ListByUser(ctx context.Context, userID uuid.UUID) ([]Warranty, error) {
	query := `
		SELECT ` + warrantySelectCols + `
		FROM warranties
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("list user warranties: %w", err)
	}
	defer rows.Close()

	list := make([]Warranty, 0)
	for rows.Next() {
		w, err := scanWarranty(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan user warranty: %w", err)
		}
		list = append(list, w)
	}
	return list, nil
}

// Activate marks a PENDING warranty as ACTIVE and calculates its expiration timestamp.
func (r *Repository) Activate(ctx context.Context, code string, in ActivateInput) (*Warranty, error) {
	query := `
		UPDATE warranties
		SET status = 'ACTIVE',
		    vehicle_model = $2,
		    license_plate = $3,
		    vin = $4,
		    odometer_km = $5,
		    installed_garage = $6,
		    activated_at = NOW(),
		    expires_at = NOW() + make_interval(months => warranty_months),
		    updated_at = NOW()
		WHERE LOWER(warranty_code) = LOWER($1)
		  AND status = 'PENDING'
		RETURNING ` + warrantySelectCols
	w, err := scanWarranty(r.pool.QueryRow(
		ctx,
		query,
		strings.TrimSpace(code),
		strings.TrimSpace(in.VehicleModel),
		strings.ToUpper(strings.TrimSpace(in.LicensePlate)),
		strings.ToUpper(strings.TrimSpace(in.VIN)),
		strings.TrimSpace(in.OdometerKM),
		strings.TrimSpace(in.InstalledGarage),
	).Scan)
	if err != nil {
		return nil, fmt.Errorf("activate warranty: %w", err)
	}
	return &w, nil
}

const claimSelectCols = `
	c.id, c.rma_code, c.warranty_id, c.warranty_code, c.user_id, c.status,
	COALESCE(c.claim_quantity, 1), c.defect_group, c.description, c.media_urls, c.return_method,
	c.inbound_tracking_code, c.outbound_tracking_code, c.quote_amount, c.quote_note,
	c.resolution_type, c.replacement_serial, c.reject_reason, c.admin_note, c.updated_by,
	COALESCE(w.part_name, ''), COALESCE(w.oem_number, ''), COALESCE(w.order_code, ''),
	COALESCE(NULLIF(c.vehicle_model, ''), w.vehicle_model, ''),
	COALESCE(NULLIF(c.license_plate, ''), w.license_plate, ''),
	COALESCE(NULLIF(c.vin, ''), w.vin, ''),
	COALESCE(NULLIF(c.odometer_km, ''), w.odometer_km, ''),
	COALESCE(NULLIF(c.installed_garage, ''), w.installed_garage, ''),
	c.created_at, c.updated_at
`

func scanClaim(scan func(dest ...any) error) (WarrantyClaim, error) {
	var c WarrantyClaim
	err := scan(
		&c.ID, &c.RMACode, &c.WarrantyID, &c.WarrantyCode, &c.UserID, &c.Status,
		&c.ClaimQuantity, &c.DefectGroup, &c.Description, &c.MediaURLs, &c.ReturnMethod,
		&c.InboundTrackingCode, &c.OutboundTrackingCode, &c.QuoteAmount, &c.QuoteNote,
		&c.ResolutionType, &c.ReplacementSerial, &c.RejectReason, &c.AdminNote, &c.UpdatedBy,
		&c.PartName, &c.OEMNumber, &c.OrderCode,
		&c.VehicleModel, &c.LicensePlate, &c.VIN, &c.OdometerKM, &c.InstalledGarage,
		&c.CreatedAt, &c.UpdatedAt,
	)
	if c.MediaURLs == nil {
		c.MediaURLs = []string{}
	}
	return c, err
}

// GetWarrantyByCode fetches a single warranty record by its warranty_code.
func (r *Repository) GetWarrantyByCode(ctx context.Context, code string) (*Warranty, error) {
	query := `SELECT ` + warrantySelectCols + ` FROM warranties WHERE LOWER(warranty_code) = LOWER($1)`
	w, err := scanWarranty(r.pool.QueryRow(ctx, query, strings.TrimSpace(code)).Scan)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrWarrantyNotFound
		}
		return nil, fmt.Errorf("get warranty by code: %w", err)
	}
	return &w, nil
}

// CreateClaim inserts a new RMA claim while enforcing the unique open-claim constraint.
func (r *Repository) CreateClaim(ctx context.Context, w *Warranty, userID uuid.UUID, in CreateClaimInput) (*WarrantyClaim, error) {
	id, err := uuid.NewV7()
	if err != nil {
		id = uuid.New()
	}
	// The tail of a v7 id is random; its head is a timestamp that repeats for hours.
	hex := strings.ReplaceAll(id.String(), "-", "")
	short := strings.ToUpper(hex[len(hex)-8:])
	rmaCode := fmt.Sprintf("RMA-%s-%s", time.Now().UTC().Format("20060102"), short)

	media := in.MediaURLs
	if media == nil {
		media = []string{}
	}

	insertQuery := `
		INSERT INTO warranty_claims (
			id, rma_code, warranty_id, warranty_code, user_id, status,
			claim_quantity, defect_group, description, media_urls, return_method,
			vehicle_model, license_plate, vin, odometer_km, installed_garage,
			created_at, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), NOW())
	`
	_, err = r.pool.Exec(ctx, insertQuery,
		id, rmaCode, w.ID, w.WarrantyCode, userID, ClaimPendingApproval,
		in.ClaimQuantity, strings.TrimSpace(in.DefectGroup), strings.TrimSpace(in.Description), media, strings.TrimSpace(in.ReturnMethod),
		strings.TrimSpace(in.VehicleModel), strings.ToUpper(strings.TrimSpace(in.LicensePlate)),
		strings.ToUpper(strings.TrimSpace(in.VIN)), strings.TrimSpace(in.OdometerKM), strings.TrimSpace(in.InstalledGarage),
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, ErrClaimAlreadyOpen
		}
		return nil, fmt.Errorf("insert warranty claim: %w", err)
	}
	claim, err := r.GetClaimByID(ctx, id)
	if err == nil {
		_ = r.AppendClaimHistory(ctx, id, ClaimPendingApproval, "", "USER")
	}
	return claim, err
}

// GetClaimByID fetches a single RMA claim joined with warranty metadata.
func (r *Repository) GetClaimByID(ctx context.Context, id uuid.UUID) (*WarrantyClaim, error) {
	query := `SELECT ` + claimSelectCols + ` FROM warranty_claims c JOIN warranties w ON w.id = c.warranty_id WHERE c.id = $1`
	c, err := scanClaim(r.pool.QueryRow(ctx, query, id).Scan)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrClaimNotFound
		}
		return nil, fmt.Errorf("get claim by id: %w", err)
	}
	return &c, nil
}

// GetClaimByRMACode fetches a single RMA claim by its public RMA code.
func (r *Repository) GetClaimByRMACode(ctx context.Context, rmaCode string) (*WarrantyClaim, error) {
	query := `SELECT ` + claimSelectCols + ` FROM warranty_claims c JOIN warranties w ON w.id = c.warranty_id WHERE LOWER(c.rma_code) = LOWER($1)`
	c, err := scanClaim(r.pool.QueryRow(ctx, query, strings.TrimSpace(rmaCode)).Scan)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrClaimNotFound
		}
		return nil, fmt.Errorf("get claim by rma code: %w", err)
	}
	return &c, nil
}

// ListClaimsByUser returns all RMA claims submitted by userID.
func (r *Repository) ListClaimsByUser(ctx context.Context, userID uuid.UUID) ([]WarrantyClaim, error) {
	query := `
		SELECT ` + claimSelectCols + `
		FROM warranty_claims c
		JOIN warranties w ON w.id = c.warranty_id
		WHERE c.user_id = $1 OR w.user_id = $1
		ORDER BY c.created_at DESC
		LIMIT 100
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("list user claims: %w", err)
	}
	defer rows.Close()

	list := make([]WarrantyClaim, 0)
	for rows.Next() {
		c, err := scanClaim(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan user claim: %w", err)
		}
		list = append(list, c)
	}
	return list, nil
}

// ListAllClaims returns RMA claims for admin operations with optional status and search filters.
func (r *Repository) ListAllClaims(ctx context.Context, statusFilter, search string) ([]WarrantyClaim, error) {
	query := `
		SELECT ` + claimSelectCols + `
		FROM warranty_claims c
		JOIN warranties w ON w.id = c.warranty_id
		WHERE ($3::uuid IS NULL OR w.order_id IN (SELECT id FROM orders WHERE seller_id = $3))
		  AND ($1 = '' OR c.status = $1)
		  AND (
			$2 = ''
			OR c.rma_code ILIKE '%' || $2 || '%'
			OR c.warranty_code ILIKE '%' || $2 || '%'
			OR w.order_code ILIKE '%' || $2 || '%'
			OR w.part_name ILIKE '%' || $2 || '%'
			OR w.license_plate ILIKE '%' || $2 || '%'
		  )
		ORDER BY c.created_at DESC
		LIMIT 200
	`
	rows, err := r.pool.Query(ctx, query, strings.TrimSpace(statusFilter), strings.TrimSpace(search), shopScope(ctx))
	if err != nil {
		return nil, fmt.Errorf("list all claims: %w", err)
	}
	defer rows.Close()

	list := make([]WarrantyClaim, 0)
	for rows.Next() {
		c, err := scanClaim(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan admin claim: %w", err)
		}
		list = append(list, c)
	}
	return list, nil
}

// UpdateClaimInboundTracking sets the customer's return tracking code and advances to IN_TRANSIT_TO_HUB.
func (r *Repository) UpdateClaimInboundTracking(ctx context.Context, id uuid.UUID, trackingCode string) (*WarrantyClaim, error) {
	query := `
		UPDATE warranty_claims
		SET inbound_tracking_code = $2,
		    status = $3,
		    updated_at = NOW()
		WHERE id = $1
		RETURNING id
	`
	var updatedID uuid.UUID
	if err := r.pool.QueryRow(ctx, query, id, strings.TrimSpace(trackingCode), ClaimInTransitToHub).Scan(&updatedID); err != nil {
		return nil, fmt.Errorf("update inbound tracking: %w", err)
	}
	return r.GetClaimByID(ctx, updatedID)
}

// UpdateClaimStatus updates the RMA claim status and optional technician/shipping fields.
func (r *Repository) UpdateClaimStatus(ctx context.Context, id uuid.UUID, nextStatus string, actorID *uuid.UUID, in AdminUpdateClaimStatusInput) (*WarrantyClaim, error) {
	quoteAmt := int64(0)
	hasQuote := false
	if in.QuoteAmount != nil {
		quoteAmt = *in.QuoteAmount
		hasQuote = true
	}

	query := `
		UPDATE warranty_claims
		SET status = $2,
		    quote_amount = CASE WHEN $3 THEN $4 ELSE quote_amount END,
		    quote_note = CASE WHEN $5 <> '' THEN $5 ELSE quote_note END,
		    resolution_type = CASE WHEN $6 <> '' THEN $6 ELSE resolution_type END,
		    replacement_serial = CASE WHEN $7 <> '' THEN $7 ELSE replacement_serial END,
		    outbound_tracking_code = CASE WHEN $8 <> '' THEN $8 ELSE outbound_tracking_code END,
		    reject_reason = CASE WHEN $9 <> '' THEN $9 ELSE reject_reason END,
		    admin_note = CASE WHEN $10 <> '' THEN $10 ELSE admin_note END,
		    updated_by = $11,
		    updated_at = NOW()
		WHERE id = $1
		RETURNING id
	`
	var updatedID uuid.UUID
	err := r.pool.QueryRow(ctx, query,
		id,
		nextStatus,
		hasQuote,
		quoteAmt,
		strings.TrimSpace(in.QuoteNote),
		strings.TrimSpace(in.ResolutionType),
		strings.TrimSpace(in.ReplacementSerial),
		strings.TrimSpace(in.OutboundTrackingCode),
		strings.TrimSpace(in.RejectReason),
		strings.TrimSpace(in.AdminNote),
		actorID,
	).Scan(&updatedID)
	if err != nil {
		return nil, fmt.Errorf("update claim status: %w", err)
	}
	claim, err := r.GetClaimByID(ctx, updatedID)
	if err == nil {
		_ = r.AppendClaimHistory(ctx, updatedID, nextStatus, "", "ADMIN")
	}
	return claim, err
}

// ListAllWarranties returns all warranty stickers for admin inspection with optional status and search filters.
func (r *Repository) ListAllWarranties(ctx context.Context, statusFilter, search string) ([]Warranty, error) {
	query := `
		SELECT ` + warrantySelectCols + `
		FROM warranties
		WHERE ($1 = '' OR (
			CASE WHEN status = 'ACTIVE' AND expires_at IS NOT NULL AND expires_at < NOW() THEN 'EXPIRED' ELSE status END
		) = $1)
		  AND (
			$2 = ''
			OR warranty_code ILIKE '%' || $2 || '%'
			OR order_code ILIKE '%' || $2 || '%'
			OR part_name ILIKE '%' || $2 || '%'
			OR oem_number ILIKE '%' || $2 || '%'
			OR license_plate ILIKE '%' || $2 || '%'
		  )
		ORDER BY created_at DESC
		LIMIT 200
	`
	rows, err := r.pool.Query(ctx, query, strings.TrimSpace(statusFilter), strings.TrimSpace(search))
	if err != nil {
		return nil, fmt.Errorf("list all warranties: %w", err)
	}
	defer rows.Close()

	list := make([]Warranty, 0)
	for rows.Next() {
		w, err := scanWarranty(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("scan admin warranty: %w", err)
		}
		list = append(list, w)
	}
	return list, nil
}

// ListAllWarrantiesAdmin returns warranties enriched with customer identity for admin.
func (r *Repository) ListAllWarrantiesAdmin(ctx context.Context, statusFilter, search string) ([]AdminWarrantyView, error) {
	query := `
		SELECT
			w.id, w.warranty_code, w.order_id, w.order_item_id, w.order_code, w.user_id, w.product_id,
			w.part_name, w.oem_number, w.brand_name, COALESCE(w.quantity, 1),
			w.warranty_months,
			CASE WHEN w.status = 'ACTIVE' AND w.expires_at IS NOT NULL AND w.expires_at < NOW() THEN 'EXPIRED' ELSE w.status END,
			w.vehicle_model, w.license_plate, w.vin, w.odometer_km, w.installed_garage,
			w.activated_at, w.expires_at, w.created_at, w.updated_at,
			COALESCE(u.full_name, '') AS customer_name,
			COALESCE(u.email, '')     AS customer_email,
			COALESCE(u.phone, '')     AS customer_phone
		FROM warranties w
		LEFT JOIN users u ON u.id = w.user_id
		WHERE ($3::uuid IS NULL OR w.order_id IN (SELECT id FROM orders WHERE seller_id = $3))
		  AND ($1 = '' OR (
			CASE WHEN w.status = 'ACTIVE' AND w.expires_at IS NOT NULL AND w.expires_at < NOW() THEN 'EXPIRED' ELSE w.status END
		) = $1)
		  AND ($2 = ''
			OR w.warranty_code ILIKE '%' || $2 || '%'
			OR w.order_code    ILIKE '%' || $2 || '%'
			OR w.part_name     ILIKE '%' || $2 || '%'
			OR w.oem_number    ILIKE '%' || $2 || '%'
			OR w.license_plate ILIKE '%' || $2 || '%'
			OR u.full_name     ILIKE '%' || $2 || '%'
			OR u.email         ILIKE '%' || $2 || '%'
		  )
		ORDER BY w.created_at DESC
		LIMIT 200
	`
	rows, err := r.pool.Query(ctx, query, strings.TrimSpace(statusFilter), strings.TrimSpace(search), shopScope(ctx))
	if err != nil {
		return nil, fmt.Errorf("list admin warranties: %w", err)
	}
	defer rows.Close()
	list := make([]AdminWarrantyView, 0)
	for rows.Next() {
		var v AdminWarrantyView
		err := rows.Scan(
			&v.ID, &v.WarrantyCode, &v.OrderID, &v.OrderItemID, &v.OrderCode, &v.UserID, &v.ProductID,
			&v.PartName, &v.OEMNumber, &v.BrandName, &v.Quantity,
			&v.WarrantyMonths, &v.Status,
			&v.VehicleModel, &v.LicensePlate, &v.VIN, &v.OdometerKM, &v.InstalledGarage,
			&v.ActivatedAt, &v.ExpiresAt, &v.CreatedAt, &v.UpdatedAt,
			&v.CustomerName, &v.CustomerEmail, &v.CustomerPhone,
		)
		if err != nil {
			return nil, fmt.Errorf("scan admin warranty view: %w", err)
		}
		list = append(list, v)
	}
	return list, nil
}

// AdminUpdateWarrantyStatus overrides a warranty sticker's status directly.
func (r *Repository) AdminUpdateWarrantyStatus(ctx context.Context, id uuid.UUID, status string) (*Warranty, error) {
	query := `UPDATE warranties SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING ` + warrantySelectCols
	row := r.pool.QueryRow(ctx, query, id, status)
	w, err := scanWarranty(row.Scan)
	if err != nil {
		return nil, fmt.Errorf("admin update warranty status: %w", err)
	}
	return &w, nil
}

// DeleteWarranty permanently removes a warranty sticker record.
func (r *Repository) DeleteWarranty(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM warranties WHERE id = $1`, id)
	return err
}

// CancelWarrantiesForOrder voids all active/pending warranties linked to a cancelled order.
func (r *Repository) CancelWarrantiesForOrder(ctx context.Context, orderID uuid.UUID) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE warranties SET status = 'VOIDED', updated_at = NOW()
		 WHERE order_id = $1 AND status NOT IN ('VOIDED', 'EXPIRED')`,
		orderID,
	)
	return err
}

// AppendClaimHistory records a state transition event for an RMA claim.
func (r *Repository) AppendClaimHistory(ctx context.Context, claimID uuid.UUID, status, note, actor string) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO warranty_claim_history (claim_id, status, note, actor) VALUES ($1, $2, $3, $4)`,
		claimID, status, note, actor,
	)
	return err
}

// GetClaimHistory returns all history entries for a claim, oldest first.
func (r *Repository) GetClaimHistory(ctx context.Context, claimID uuid.UUID) ([]ClaimHistory, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, claim_id, status, note, actor, created_at
		 FROM warranty_claim_history WHERE claim_id = $1 ORDER BY created_at ASC`,
		claimID,
	)
	if err != nil {
		return nil, fmt.Errorf("get claim history: %w", err)
	}
	defer rows.Close()
	list := make([]ClaimHistory, 0)
	for rows.Next() {
		var h ClaimHistory
		if err := rows.Scan(&h.ID, &h.ClaimID, &h.Status, &h.Note, &h.Actor, &h.CreatedAt); err != nil {
			return nil, err
		}
		list = append(list, h)
	}
	return list, nil
}

// ResubmitClaim resets a REJECTED claim to PENDING_APPROVAL with updated user data.
func (r *Repository) ResubmitClaim(ctx context.Context, rmaCode string, userID uuid.UUID, in ResubmitClaimInput) (*WarrantyClaim, error) {
	media := in.MediaURLs
	if media == nil {
		media = []string{}
	}
	var id uuid.UUID
	err := r.pool.QueryRow(ctx,
		`UPDATE warranty_claims
		 SET status = $2,
		     defect_group     = $3,
		     description      = $4,
		     media_urls       = $5,
		     return_method    = $6,
		     vehicle_model    = $7,
		     license_plate    = $8,
		     vin              = $9,
		     odometer_km      = $10,
		     installed_garage = $11,
		     reject_reason    = '',
		     updated_at       = NOW()
		 WHERE rma_code = $1 AND status = 'REJECTED' AND user_id = $12
		 RETURNING id`,
		rmaCode,
		ClaimPendingApproval,
		strings.TrimSpace(in.DefectGroup),
		strings.TrimSpace(in.Description),
		media,
		strings.TrimSpace(in.ReturnMethod),
		strings.TrimSpace(in.VehicleModel),
		strings.ToUpper(strings.TrimSpace(in.LicensePlate)),
		strings.ToUpper(strings.TrimSpace(in.VIN)),
		strings.TrimSpace(in.OdometerKM),
		strings.TrimSpace(in.InstalledGarage),
		userID,
	).Scan(&id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("claim not found or not in REJECTED state")
		}
		return nil, fmt.Errorf("resubmit claim: %w", err)
	}
	claim, err := r.GetClaimByID(ctx, id)
	if err == nil {
		_ = r.AppendClaimHistory(ctx, id, ClaimPendingApproval, "Người dùng chỉnh sửa và gửi lại", "USER")
	}
	return claim, err
}

// shopScope is the shop a Seller Center request is limited to, nil for admin.
func shopScope(ctx context.Context) *uuid.UUID {
	id, err := authz.GetSellerID(ctx)
	if err != nil {
		return nil
	}
	return &id
}

// ShopOwnsClaim reports whether the claim belongs to an order of this shop.
func (r *Repository) ShopOwnsClaim(ctx context.Context, claimID, shop uuid.UUID) bool {
	var ok bool
	err := r.pool.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM warranty_claims c JOIN warranties w ON w.id = c.warranty_id
		JOIN orders o ON o.id = w.order_id WHERE c.id = $1 AND o.seller_id = $2)`, claimID, shop).Scan(&ok)
	return err == nil && ok
}
