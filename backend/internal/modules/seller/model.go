package seller

import (
	"time"

	"github.com/google/uuid"
)

const (
	StatusPending   = "PENDING"
	StatusApproved  = "APPROVED"
	StatusRejected  = "REJECTED"
	StatusSuspended = "SUSPENDED"
)

// Seller represents a merchant shop on the marketplace.
type Seller struct {
	ID                uuid.UUID  `json:"id"`
	UserID            *uuid.UUID `json:"user_id,omitempty"`
	Code              string     `json:"code"`
	ShopName          string     `json:"shop_name"`
	Slug              string     `json:"slug"`
	Phone             string     `json:"phone"`
	Address           string     `json:"address"`
	Province          string     `json:"province"`
	LogoURL           string     `json:"logo_url"`
	Description       string     `json:"description"`
	BankCode          string     `json:"bank_code"`
	BankName          string     `json:"bank_name"`
	BankAccountNumber string     `json:"bank_account_number"`
	BankAccountName   string     `json:"bank_account_name"`
	SupportsCOD       bool       `json:"supports_cod"`
	ApprovalStatus    string     `json:"approval_status"`
	IsPlatformOwned   bool       `json:"is_platform_owned"`
	CommissionRate    float64    `json:"commission_rate"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// PublicSeller exposes only safe public storefront details for a shop.
type PublicSeller struct {
	ID              uuid.UUID `json:"id"`
	Code            string    `json:"code"`
	ShopName        string    `json:"shop_name"`
	Slug            string    `json:"slug"`
	Province        string    `json:"province"`
	LogoURL         string    `json:"logo_url"`
	Description     string    `json:"description"`
	SupportsCOD     bool      `json:"supports_cod"`
	IsPlatformOwned bool      `json:"is_platform_owned"`
	CreatedAt       time.Time `json:"created_at"`
}

// ApplySellerInput captures seller onboarding form data.
type ApplySellerInput struct {
	ShopName          string `json:"shop_name"`
	Phone             string `json:"phone"`
	Address           string `json:"address"`
	Province          string `json:"province"`
	LogoURL           string `json:"logo_url"`
	Description       string `json:"description"`
	BankCode          string `json:"bank_code"`
	BankName          string `json:"bank_name"`
	BankAccountNumber string `json:"bank_account_number"`
	BankAccountName   string `json:"bank_account_name"`
	SupportsCOD       *bool  `json:"supports_cod"`
}

// UpdateStatusInput carries admin approval decision.
type UpdateStatusInput struct {
	Status string `json:"status"`
}

// SellerProduct represents a product owned by a specific seller.
type SellerProduct struct {
	ID             uuid.UUID `json:"id"`
	SellerID       uuid.UUID `json:"seller_id"`
	OEMNumber      string    `json:"oem_number"`
	SKU            string    `json:"sku"`
	Name           string    `json:"name"`
	Slug           string    `json:"slug"`
	BrandID        uuid.UUID `json:"brand_id"`
	CategoryID     uuid.UUID `json:"category_id"`
	Grade          string    `json:"grade"`
	RetailPrice    int64     `json:"retail_price"`
	StockQuantity  int       `json:"stock_quantity"`
	WarrantyMonths int       `json:"warranty_months"`
	ImageURL       string    `json:"image_url"`
	Description    string    `json:"description"`
	IsActive       bool      `json:"is_active"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
	SoldCount      int       `json:"sold_count"`
	RatingCount    int       `json:"rating_count"`
	RatingAvg      float64   `json:"rating_avg"`
}

// UpsertSellerProductInput defines seller product creation/update payload.
type UpsertSellerProductInput struct {
	OEMNumber      string    `json:"oem_number"`
	SKU            string    `json:"sku"`
	Name           string    `json:"name"`
	BrandID        uuid.UUID `json:"brand_id"`
	CategoryID     uuid.UUID `json:"category_id"`
	Grade          string    `json:"grade"`
	RetailPrice    int64     `json:"retail_price"`
	StockQuantity  int       `json:"stock_quantity"`
	WarrantyMonths int       `json:"warranty_months"`
	ImageURL       string    `json:"image_url"`
	Description    string    `json:"description"`
	IsActive       *bool     `json:"is_active"`
	VehicleIDs     []string  `json:"vehicle_ids"`
}

// SellerOrder summarizes a sub-order assigned to a seller.
type SellerOrder struct {
	ID               uuid.UUID `json:"id"`
	OrderCode        string    `json:"order_code"`
	SellerID         uuid.UUID `json:"seller_id"`
	CustomerName     string    `json:"customer_name"`
	Phone            string    `json:"phone"`
	Address          string    `json:"address"`
	TotalAmount      int64     `json:"total_amount"`
	ShippingFee      int64     `json:"shipping_fee"`
	CommissionAmount int64     `json:"commission_amount"`
	PaymentMethod    string    `json:"payment_method"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// PublicShopResponse returns shop metadata alongside its active products.
type PublicShopResponse struct {
	Seller   PublicSeller    `json:"seller"`
	Products []SellerProduct `json:"products"`
}
