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
	Province        string    `json:"province"`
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
	Provinces        []string `json:"provinces"`
	Total            int      `json:"total"`
	Page             int      `json:"page"`
	Limit            int      `json:"limit"`
	TotalPages       int      `json:"totalPages"`
}

// GarageOrderSummary summarizes recent orders placed by a partner garage.
type GarageOrderSummary struct {
	OrderCode     string    `json:"orderCode"`
	TotalAmount   int64     `json:"totalAmount"`
	PaymentMethod string    `json:"paymentMethod"`
	Status        string    `json:"status"`
	VINNote       string    `json:"vinNote"`
	CreatedAt     time.Time `json:"createdAt"`
}

// GarageDetail wraps garage profile with recent order history.
type GarageDetail struct {
	Garage       Garage               `json:"garage"`
	RecentOrders []GarageOrderSummary `json:"recentOrders"`
}

// UnlinkedGarageUser represents a registered GARAGE account not yet onboarded as a B2B partner.
type UnlinkedGarageUser struct {
	ID        uuid.UUID `json:"id"`
	FullName  string    `json:"full_name"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone"`
	CreatedAt time.Time `json:"created_at"`
}

// CreateGarageInput defines parameters for onboarding a new garage.
type CreateGarageInput struct {
	UserID          *uuid.UUID `json:"user_id,omitempty"`
	Email           *string    `json:"email,omitempty"`
	Password        *string    `json:"password,omitempty"`
	Code            string     `json:"code"`
	Name            string     `json:"name"`
	ManagerName     string     `json:"manager_name"`
	Phone           string     `json:"phone"`
	Address         string     `json:"address"`
	Province        string     `json:"province"`
	Tier            string     `json:"tier"`
	DiscountPercent int        `json:"discount_percent"`
	CreditLimit     int64      `json:"credit_limit"`
	CurrentDebt     int64      `json:"current_debt"`
}

// UpdateGarageInput modifies partner garage profile, credit limit, or discount tier.
type UpdateGarageInput struct {
	Name            *string `json:"name,omitempty"`
	ManagerName     *string `json:"manager_name,omitempty"`
	Phone           *string `json:"phone,omitempty"`
	Address         *string `json:"address,omitempty"`
	Province        *string `json:"province,omitempty"`
	Tier            *string `json:"tier,omitempty"`
	DiscountPercent *int    `json:"discount_percent,omitempty"`
	CreditLimit     *int64  `json:"credit_limit,omitempty"`
	CurrentDebt     *int64  `json:"current_debt,omitempty"`
	Status          *string `json:"status,omitempty"`
}

// UpdateGarageStatusInput modifies partnership standing.
type UpdateGarageStatusInput struct {
	Status string `json:"status"`
}
