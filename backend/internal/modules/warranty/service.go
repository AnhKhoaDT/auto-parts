package warranty

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
)

var (
	ErrForbidden          = errors.New("you do not have permission to access this warranty")
	ErrWarrantyNotActive  = errors.New("warranty must be ACTIVE and unexpired to submit an RMA claim")
	ErrInvalidTransition  = errors.New("invalid RMA state transition")
	ErrInvalidClaimInput  = errors.New("invalid RMA claim input")
)

var allowedClaimTransitions = map[string]map[string]bool{
	ClaimPendingApproval: {
		ClaimApprovedWaitShip: true,
		ClaimRejected:         true,
	},
	ClaimApprovedWaitShip: {
		ClaimInTransitToHub:     true,
		ClaimReceivedInspecting: true,
		ClaimRejected:           true,
	},
	ClaimInTransitToHub: {
		ClaimReceivedInspecting: true,
	},
	ClaimReceivedInspecting: {
		ClaimQuotePending: true,
		ClaimRepairing:    true,
		ClaimReplacing:    true,
		ClaimRejected:     true,
	},
	ClaimQuotePending: {
		ClaimRepairing:    true,
		ClaimShippingBack: true,
		ClaimRejected:     true,
	},
	ClaimRepairing: {
		ClaimShippingBack: true,
		ClaimCompleted:    true,
	},
	ClaimReplacing: {
		ClaimShippingBack: true,
		ClaimCompleted:    true,
	},
	ClaimShippingBack: {
		ClaimCompleted: true,
	},
}

// Service orchestrates electronic warranty creation, lookup, activation, and RMA claims.
type Service struct {
	repo  *Repository
	audit *audit.Service
}

// NewService constructs a warranty Service.
func NewService(repo *Repository, auditSvc *audit.Service) *Service {
	return &Service{repo: repo, audit: auditSvc}
}

// CreateForOrder generates warranty records when a new order is placed.
func (s *Service) CreateForOrder(ctx context.Context, orderID uuid.UUID) error {
	return s.repo.CreateForOrder(ctx, orderID)
}

// Lookup returns matching warranty records, masking vehicle PII for non-owners.
func (s *Service) Lookup(ctx context.Context, code string, viewer *authz.Actor) ([]Warranty, error) {
	list, err := s.repo.Lookup(ctx, code)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if !canViewFullWarranty(list[i], viewer) {
			list[i] = maskWarrantyForGuest(list[i])
		}
	}
	return list, nil
}

func canViewFullWarranty(w Warranty, viewer *authz.Actor) bool {
	if viewer == nil || viewer.ID == uuid.Nil {
		return false
	}
	if strings.EqualFold(viewer.Role, "ADMIN") {
		return true
	}
	return w.UserID != nil && *w.UserID == viewer.ID
}

func maskWarrantyForGuest(w Warranty) Warranty {
	w.UserID = nil
	w.OrderCode = maskCode(w.OrderCode)
	w.LicensePlate = maskPlate(w.LicensePlate)
	w.VIN = maskVIN(w.VIN)
	if w.OdometerKM != "" {
		w.OdometerKM = "***"
	}
	if w.InstalledGarage != "" {
		w.InstalledGarage = "***"
	}
	return w
}

func maskCode(v string) string {
	if len(v) <= 4 {
		return "***"
	}
	return v[:3] + "***" + v[len(v)-2:]
}

func maskPlate(v string) string {
	if len(v) <= 4 {
		return ""
	}
	return v[:3] + "****" + v[len(v)-2:]
}

func maskVIN(v string) string {
	if len(v) <= 6 {
		return ""
	}
	return v[:3] + "********" + v[len(v)-3:]
}

// ListByUser returns all warranty records belonging to userID.
func (s *Service) ListByUser(ctx context.Context, userID uuid.UUID) ([]Warranty, error) {
	return s.repo.ListByUser(ctx, userID)
}

// Activate validates vehicle fields and activates a PENDING warranty sticker.
func (s *Service) Activate(ctx context.Context, code string, in ActivateInput) (*Warranty, error) {
	if strings.TrimSpace(in.LicensePlate) == "" {
		return nil, fmt.Errorf("license plate is required")
	}
	return s.repo.Activate(ctx, code, in)
}

// CreateClaim validates ownership, active coverage, and submits a new RMA ticket.
func (s *Service) CreateClaim(ctx context.Context, warrantyCode string, actor authz.Actor, in CreateClaimInput, ipAddr string) (*WarrantyClaim, error) {
	w, err := s.repo.GetWarrantyByCode(ctx, warrantyCode)
	if err != nil {
		return nil, err
	}
	if !strings.EqualFold(actor.Role, "ADMIN") && (w.UserID == nil || *w.UserID != actor.ID) {
		return nil, ErrForbidden
	}
	if w.Status != "ACTIVE" {
		return nil, ErrWarrantyNotActive
	}
	if strings.TrimSpace(in.DefectGroup) == "" || strings.TrimSpace(in.Description) == "" {
		return nil, fmt.Errorf("%w: defect_group and description are required", ErrInvalidClaimInput)
	}
	if strings.TrimSpace(in.LicensePlate) == "" {
		return nil, fmt.Errorf("%w: license_plate is required", ErrInvalidClaimInput)
	}
	if in.ClaimQuantity <= 0 {
		in.ClaimQuantity = 1
	}
	maxQty := w.Quantity
	if maxQty < 1 {
		maxQty = 1
	}
	if in.ClaimQuantity > maxQty {
		return nil, fmt.Errorf("%w: claim_quantity cannot exceed purchased quantity (%d)", ErrInvalidClaimInput, maxQty)
	}
	if len(in.MediaURLs) == 0 {
		return nil, fmt.Errorf("%w: at least one defect photo or video is required", ErrInvalidClaimInput)
	}
	switch strings.TrimSpace(in.ReturnMethod) {
	case "SELF_SHIP", "STORE_DROP_OFF", "PICKUP_REQUEST":
	case "":
		in.ReturnMethod = "SELF_SHIP"
	default:
		return nil, fmt.Errorf("%w: invalid return_method", ErrInvalidClaimInput)
	}

	claim, err := s.repo.CreateClaim(ctx, w, actor.ID, in)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actor.ID,
			ActorEmail:  actor.Email,
			ActorRole:   actor.Role,
			Action:      "RMA_CLAIM_CREATED",
			EntityType:  "WARRANTY_CLAIM",
			EntityID:    claim.RMACode,
			Description: fmt.Sprintf("Submitted RMA %s for warranty %s", claim.RMACode, claim.WarrantyCode),
			Metadata:    map[string]any{"warranty_code": claim.WarrantyCode, "defect_group": claim.DefectGroup, "return_method": claim.ReturnMethod},
			IPAddress:   ipAddr,
			Status:      "SUCCESS",
		})
	}
	return claim, nil
}

// ListClaimsByUser returns all RMA claims belonging to userID.
func (s *Service) ListClaimsByUser(ctx context.Context, userID uuid.UUID) ([]WarrantyClaim, error) {
	return s.repo.ListClaimsByUser(ctx, userID)
}

// SubmitInboundTracking lets the customer attach a return shipping code and move to IN_TRANSIT_TO_HUB.
func (s *Service) SubmitInboundTracking(ctx context.Context, rmaCode string, actor authz.Actor, trackingCode string, ipAddr string) (*WarrantyClaim, error) {
	claim, err := s.repo.GetClaimByRMACode(ctx, rmaCode)
	if err != nil {
		return nil, err
	}
	if !strings.EqualFold(actor.Role, "ADMIN") && (claim.UserID == nil || *claim.UserID != actor.ID) {
		return nil, ErrForbidden
	}
	if claim.Status != ClaimApprovedWaitShip {
		return nil, fmt.Errorf("%w: inbound tracking can only be added in APPROVED_WAIT_SHIP", ErrInvalidTransition)
	}
	if strings.TrimSpace(trackingCode) == "" {
		return nil, fmt.Errorf("%w: tracking_code is required", ErrInvalidClaimInput)
	}
	updated, err := s.repo.UpdateClaimInboundTracking(ctx, claim.ID, trackingCode)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actor.ID,
			ActorEmail:  actor.Email,
			ActorRole:   actor.Role,
			Action:      "RMA_INBOUND_SHIPPED",
			EntityType:  "WARRANTY_CLAIM",
			EntityID:    updated.RMACode,
			Description: fmt.Sprintf("Customer submitted inbound tracking %s", updated.InboundTrackingCode),
			Metadata:    map[string]any{"from_status": claim.Status, "to_status": updated.Status, "tracking_code": updated.InboundTrackingCode},
			IPAddress:   ipAddr,
			Status:      "SUCCESS",
		})
	}
	return updated, nil
}

// SubmitQuoteDecision lets the customer accept or reject an out-of-warranty repair quote.
func (s *Service) SubmitQuoteDecision(ctx context.Context, rmaCode string, actor authz.Actor, accept bool, ipAddr string) (*WarrantyClaim, error) {
	claim, err := s.repo.GetClaimByRMACode(ctx, rmaCode)
	if err != nil {
		return nil, err
	}
	if !strings.EqualFold(actor.Role, "ADMIN") && (claim.UserID == nil || *claim.UserID != actor.ID) {
		return nil, ErrForbidden
	}
	if claim.Status != ClaimQuotePending {
		return nil, fmt.Errorf("%w: quote decision only allowed in QUOTE_PENDING", ErrInvalidTransition)
	}
	nextStatus := ClaimShippingBack
	note := "Customer declined repair quote; returning original item"
	if accept {
		nextStatus = ClaimRepairing
		note = "Customer approved repair quote"
	}
	updated, err := s.repo.UpdateClaimStatus(ctx, claim.ID, nextStatus, &actor.ID, AdminUpdateClaimStatusInput{
		AdminNote: note,
	})
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actor.ID,
			ActorEmail:  actor.Email,
			ActorRole:   actor.Role,
			Action:      "RMA_QUOTE_DECISION",
			EntityType:  "WARRANTY_CLAIM",
			EntityID:    updated.RMACode,
			Description: note,
			Metadata:    map[string]any{"accept": accept, "from_status": claim.Status, "to_status": updated.Status, "quote_amount": claim.QuoteAmount},
			IPAddress:   ipAddr,
			Status:      "SUCCESS",
		})
	}
	return updated, nil
}

// ListAllClaims returns all RMA claims for admin operations.
func (s *Service) ListAllClaims(ctx context.Context, statusFilter, search string) ([]WarrantyClaim, error) {
	return s.repo.ListAllClaims(ctx, statusFilter, search)
}

// ListAllWarranties returns all electronic warranty records for admin operations.
func (s *Service) ListAllWarranties(ctx context.Context, statusFilter, search string) ([]Warranty, error) {
	return s.repo.ListAllWarranties(ctx, statusFilter, search)
}

// AdminTransitionClaimStatus validates the RMA State Machine transition and records an audit entry.
func (s *Service) AdminTransitionClaimStatus(ctx context.Context, claimID uuid.UUID, actor authz.Actor, in AdminUpdateClaimStatusInput, ipAddr string) (*WarrantyClaim, error) {
	claim, err := s.repo.GetClaimByID(ctx, claimID)
	if err != nil {
		return nil, err
	}
	nextStatus := strings.TrimSpace(in.Status)
	if nextStatus == "" || !allowedClaimTransitions[claim.Status][nextStatus] {
		return nil, fmt.Errorf("%w: %s -> %s", ErrInvalidTransition, claim.Status, nextStatus)
	}
	if nextStatus == ClaimQuotePending && (in.QuoteAmount == nil || *in.QuoteAmount <= 0) {
		return nil, fmt.Errorf("%w: positive quote_amount is required for QUOTE_PENDING", ErrInvalidClaimInput)
	}
	if nextStatus == ClaimRejected && strings.TrimSpace(in.RejectReason) == "" {
		return nil, fmt.Errorf("%w: reject_reason is required for REJECTED", ErrInvalidClaimInput)
	}

	updated, err := s.repo.UpdateClaimStatus(ctx, claim.ID, nextStatus, &actor.ID, in)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actor.ID,
			ActorEmail:  actor.Email,
			ActorRole:   actor.Role,
			Action:      "RMA_STATUS_UPDATED",
			EntityType:  "WARRANTY_CLAIM",
			EntityID:    updated.RMACode,
			Description: fmt.Sprintf("RMA %s transitioned %s -> %s", updated.RMACode, claim.Status, updated.Status),
			Metadata: map[string]any{
				"from_status":        claim.Status,
				"to_status":          updated.Status,
				"quote_amount":       updated.QuoteAmount,
				"resolution_type":    updated.ResolutionType,
				"replacement_serial": updated.ReplacementSerial,
				"outbound_tracking":  updated.OutboundTrackingCode,
				"reject_reason":      updated.RejectReason,
			},
			IPAddress: ipAddr,
			Status:    "SUCCESS",
		})
	}
	return updated, nil
}
