package b2b

import (
	"time"

	"github.com/google/uuid"
)

// Garage represents a verified automotive B2B partner workshop.
type Garage struct {
	ID              uuid.UUID `json:"id"`
	Code            string    `json:"code"`
	Name            string    `json:"name"`
	ManagerName     string    `json:"manager_name"`
	Phone           string    `json:"phone"`
	Address         string    `json:"address"`
	Tier            string    `json:"tier"`
	DiscountPercent int       `json:"discount_percent"`
	CreditLimit     int64     `json:"credit_limit"`
	CurrentDebt     int64     `json:"current_debt"`
	Status          string    `json:"status"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

// B2BMetrics holds aggregate partner ledger statistics.
type B2BMetrics struct {
	TotalGarages     int      `json:"totalGarages"`
	TotalCreditLimit int64    `json:"totalCreditLimit"`
	TotalCurrentDebt int64    `json:"totalCurrentDebt"`
	ActiveGarages    int      `json:"activeGarages"`
	Garages          []Garage `json:"garages"`
}

// CreateGarageInput defines parameters for onboarding a new garage.
type CreateGarageInput struct {
	Code            string `json:"code"`
	Name            string `json:"name"`
	ManagerName     string `json:"manager_name"`
	Phone           string `json:"phone"`
	Address         string `json:"address"`
	Tier            string `json:"tier"`
	DiscountPercent int    `json:"discount_percent"`
	CreditLimit     int64  `json:"credit_limit"`
}

// UpdateGarageStatusInput modifies partnership standing.
type UpdateGarageStatusInput struct {
	Status string `json:"status"`
}
