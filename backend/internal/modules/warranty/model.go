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
