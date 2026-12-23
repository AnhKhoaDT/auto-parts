package warranty

import (
	"time"

	"github.com/google/uuid"
)

// Warranty represents an electronic QR warranty record for a purchased part.
type Warranty struct {
	ID              uuid.UUID  `json:"id"`
	WarrantyCode    string     `json:"warranty_code"`
	OrderID         uuid.UUID  `json:"order_id"`
	OrderItemID     *uuid.UUID `json:"order_item_id,omitempty"`
	OrderCode       string     `json:"order_code"`
	UserID          *uuid.UUID `json:"user_id,omitempty"`
	ProductID       *uuid.UUID `json:"product_id,omitempty"`
	PartName        string     `json:"part_name"`
	OEMNumber       string     `json:"oem_number"`
	BrandName       string     `json:"brand_name"`
	Quantity        int        `json:"quantity"`
	WarrantyMonths  int        `json:"warranty_months"`
	Status          string     `json:"status"`
	VehicleModel    string     `json:"vehicle_model"`
	LicensePlate    string     `json:"license_plate"`
	VIN             string     `json:"vin"`
	OdometerKM      string     `json:"odometer_km"`
	InstalledGarage string     `json:"installed_garage"`
	ActivatedAt     *time.Time `json:"activated_at,omitempty"`
	ExpiresAt       *time.Time `json:"expires_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// ActivateInput holds vehicle and installation details for activating a warranty.
type ActivateInput struct {
	VehicleModel    string `json:"vehicle_model"`
	LicensePlate    string `json:"license_plate"`
	VIN             string `json:"vin"`
	OdometerKM      string `json:"odometer_km"`
	InstalledGarage string `json:"installed_garage"`
}

// RMA claim status constants.
const (
	ClaimPendingApproval    = "PENDING_APPROVAL"
	ClaimApprovedWaitShip   = "APPROVED_WAIT_SHIP"
	ClaimInTransitToHub     = "IN_TRANSIT_TO_HUB"
	ClaimReceivedInspecting = "RECEIVED_INSPECTING"
	ClaimQuotePending       = "QUOTE_PENDING"
	ClaimRepairing          = "REPAIRING"
	ClaimReplacing          = "REPLACING"
	ClaimShippingBack       = "SHIPPING_BACK"
	ClaimCompleted          = "COMPLETED"
	ClaimRejected           = "REJECTED"
	ClaimCancelled          = "CANCELLED"
)

// WarrantyClaim represents a Return Merchandise Authorization (RMA) ticket linked to a warranty.
type WarrantyClaim struct {
	ID                   uuid.UUID  `json:"id"`
	RMACode              string     `json:"rma_code"`
	WarrantyID           uuid.UUID  `json:"warranty_id"`
	WarrantyCode         string     `json:"warranty_code"`
	UserID               *uuid.UUID `json:"user_id,omitempty"`
	Status               string     `json:"status"`
	ClaimQuantity        int        `json:"claim_quantity"`
	DefectGroup          string     `json:"defect_group"`
	Description          string     `json:"description"`
	MediaURLs            []string   `json:"media_urls"`
	ReturnMethod         string     `json:"return_method"`
	InboundTrackingCode  string     `json:"inbound_tracking_code"`
	OutboundTrackingCode string     `json:"outbound_tracking_code"`
	QuoteAmount          int64      `json:"quote_amount"`
	QuoteNote            string     `json:"quote_note"`
	ResolutionType       string     `json:"resolution_type"`
	ReplacementSerial    string     `json:"replacement_serial"`
	RejectReason         string     `json:"reject_reason"`
	AdminNote            string     `json:"admin_note"`
	UpdatedBy            *uuid.UUID `json:"updated_by,omitempty"`
	PartName             string     `json:"part_name,omitempty"`
	OEMNumber            string     `json:"oem_number,omitempty"`
	OrderCode            string     `json:"order_code,omitempty"`
	VehicleModel         string     `json:"vehicle_model,omitempty"`
	LicensePlate         string     `json:"license_plate,omitempty"`
	VIN                  string     `json:"vin,omitempty"`
	OdometerKM           string     `json:"odometer_km,omitempty"`
	InstalledGarage      string     `json:"installed_garage,omitempty"`
	CreatedAt            time.Time  `json:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at"`
}

// CreateClaimInput holds customer submission fields for a new RMA ticket.
type CreateClaimInput struct {
	ClaimQuantity   int      `json:"claim_quantity"`
	DefectGroup     string   `json:"defect_group"`
	Description     string   `json:"description"`
	MediaURLs       []string `json:"media_urls"`
	ReturnMethod    string   `json:"return_method"`
	VehicleModel    string   `json:"vehicle_model"`
	LicensePlate    string   `json:"license_plate"`
	VIN             string   `json:"vin"`
	OdometerKM      string   `json:"odometer_km"`
	InstalledGarage string   `json:"installed_garage"`
}

// InboundTrackingInput holds the customer's return shipment tracking number.
type InboundTrackingInput struct {
	TrackingCode string `json:"tracking_code"`
}

// QuoteDecisionInput records the customer's acceptance or rejection of a repair quote.
type QuoteDecisionInput struct {
	Accept bool `json:"accept"`
}

// AdminWarrantyView extends Warranty with customer identity fields for admin inspection.
type AdminWarrantyView struct {
	Warranty
	CustomerName  string `json:"customer_name"`
	CustomerEmail string `json:"customer_email"`
	CustomerPhone string `json:"customer_phone"`
}

// AdminUpdateWarrantyStatusInput holds the target status for a direct admin override.
type AdminUpdateWarrantyStatusInput struct {
	Status string `json:"status"`
}

// ResubmitClaimInput holds the updated fields when a user resubmits a rejected claim.
type ResubmitClaimInput struct {
	DefectGroup     string   `json:"defect_group"`
	Description     string   `json:"description"`
	MediaURLs       []string `json:"media_urls"`
	ReturnMethod    string   `json:"return_method"`
	VehicleModel    string   `json:"vehicle_model"`
	LicensePlate    string   `json:"license_plate"`
	VIN             string   `json:"vin"`
	OdometerKM      string   `json:"odometer_km"`
	InstalledGarage string   `json:"installed_garage"`
}

// ClaimHistory records a single state transition event for an RMA claim.
type ClaimHistory struct {
	ID        uuid.UUID `json:"id"`
	ClaimID   uuid.UUID `json:"claim_id"`
	Status    string    `json:"status"`
	Note      string    `json:"note"`
	Actor     string    `json:"actor"`
	CreatedAt time.Time `json:"created_at"`
}

// AdminUpdateClaimStatusInput holds admin/technician state transition parameters.
type AdminUpdateClaimStatusInput struct {
	Status               string `json:"status"`
	QuoteAmount          *int64 `json:"quote_amount,omitempty"`
	QuoteNote            string `json:"quote_note"`
	ResolutionType       string `json:"resolution_type"`
	ReplacementSerial    string `json:"replacement_serial"`
	OutboundTrackingCode string `json:"outbound_tracking_code"`
	RejectReason         string `json:"reject_reason"`
	AdminNote            string `json:"admin_note"`
}
