package order

import (
	"time"

	"github.com/google/uuid"
)

// OrderItem represents a line item in an automotive parts order.
type OrderItem struct {
	ID          uuid.UUID  `json:"id"`
	OrderID     uuid.UUID  `json:"order_id"`
	SellerID    uuid.UUID  `json:"seller_id"`
	ProductID   *uuid.UUID `json:"product_id,omitempty"`
	TierID      *uuid.UUID `json:"tier_id,omitempty"`
	ProductName string     `json:"name"`
	OEMNumber   string     `json:"oem"`
	Quantity    int        `json:"quantity"`
	UnitPrice   int64      `json:"price"`
	CreatedAt   time.Time  `json:"created_at"`
}

// OrderHistoryEntry records a status or metadata change event for an order.
type OrderHistoryEntry struct {
	ID        uuid.UUID `json:"id"`
	OrderID   uuid.UUID `json:"orderId"`
	Status    string    `json:"status"`
	Note      string    `json:"note"`
	Actor     string    `json:"actor"`
	CreatedAt time.Time `json:"createdAt"`
}

// Order represents an order placed by customer or garage with fulfillment tracking.
type Order struct {
	ID               uuid.UUID           `json:"id"`
	OrderCode        string              `json:"orderCode"`
	ParentOrderID    *uuid.UUID          `json:"parentOrderId,omitempty"`
	GroupCode        string              `json:"groupCode,omitempty"`
	GroupTotalAmount int64               `json:"groupTotalAmount,omitempty"`
	SellerID         uuid.UUID           `json:"sellerId"`
	CommissionRate   float64             `json:"commissionRate,omitempty"`
	CommissionAmount int64               `json:"commissionAmount,omitempty"`
	PaymentFlow      string              `json:"paymentFlow,omitempty"`
	ShopName         string              `json:"shopName,omitempty"`
	BankCode         string              `json:"bankCode,omitempty"`
	BankName         string              `json:"bankName,omitempty"`
	BankAccountNo    string              `json:"bankAccountNumber,omitempty"`
	BankAccountName  string              `json:"bankAccountName,omitempty"`
	SubOrders        []Order             `json:"subOrders,omitempty"`
	UserID           *uuid.UUID          `json:"user_id,omitempty"`
	CustomerName     string              `json:"customerName"`
	Phone            string              `json:"phone"`
	Address          string              `json:"address"`
	VINNote          string              `json:"vinNote"`
	TotalAmount      int64               `json:"totalAmount"`
	ShippingMethod   string              `json:"shippingMethod"`
	ShippingFee      int64               `json:"shippingFee"`
	DiscountAmount   int64               `json:"discountAmount"`
	CouponCode       *string             `json:"couponCode,omitempty"`
	PaymentMethod    string              `json:"paymentMethod"`
	Status           string              `json:"status"`
	PaymentExpiresAt *time.Time          `json:"paymentExpiresAt,omitempty"`
	TransferredAt    *time.Time          `json:"transferReportedAt,omitempty"`
	PlatformSubsidy  int64               `json:"platformSubsidy,omitempty"`
	VATInfo          map[string]any      `json:"vatInfo,omitempty"`
	Items            []OrderItem         `json:"items"`
	History          []OrderHistoryEntry `json:"history,omitempty"`
	CreatedAt        time.Time           `json:"createdAt"`
	UpdatedAt        time.Time           `json:"updatedAt"`
}

// CreateOrderItemInput defines payload for item in checkout request.
type CreateOrderItemInput struct {
	ProductID   *uuid.UUID `json:"product_id"`
	TierID      *uuid.UUID `json:"tier_id"`
	ProductName string     `json:"name"`
	OEMNumber   string     `json:"oem"`
	Quantity    int        `json:"quantity"`
	UnitPrice   int64      `json:"price"`
}

// CreateOrderInput defines validated fields needed to create an order.
type CreateOrderInput struct {
	CustomerName   string                 `json:"customerName"`
	Phone          string                 `json:"phone"`
	Address        string                 `json:"address"`
	VINNote        string                 `json:"vinNote"`
	PaymentMethod  string                 `json:"paymentMethod"`
	ShippingMethod string                 `json:"shippingMethod"`
	CouponCode     string                 `json:"couponCode"`
	TotalAmount    int64                  `json:"totalAmount"`
	Items          []CreateOrderItemInput `json:"items"`
	VATInfo        map[string]any         `json:"vatInfo"`
	IdempotencyKey string                 `json:"idempotencyKey"`
}

// UpdateOrderStatusInput carries new operational state for fulfillment.
type UpdateOrderStatusInput struct {
	Status string `json:"status"`
	Reason string `json:"reason"`
}

// UpdateOrderInput carries editable customer and delivery metadata for an order.
type UpdateOrderInput struct {
	CustomerName string `json:"customerName"`
	Phone        string `json:"phone"`
	Address      string `json:"address"`
	VINNote      string `json:"vinNote"`
}

// DailyRevenueItem holds revenue and count for one day in the chart.
type DailyRevenueItem struct {
	DateLabel  string `json:"date"`
	ISODate    string `json:"isoDate"`
	Revenue    int64  `json:"revenue"`
	OrderCount int    `json:"orderCount"`
}

// CategoryShareItem represents sales distribution per category.
type CategoryShareItem struct {
	CategoryID uuid.UUID `json:"categoryId"`
	Code       string    `json:"code"`
	Name       string    `json:"name"`
	Revenue    int64     `json:"revenue"`
	Percentage int       `json:"percentage"`
	OrderCount int       `json:"orderCount"`
	ItemsSold  int       `json:"itemsSold"`
}

// PaginatedOrders wraps paginated admin order results.
type PaginatedOrders struct {
	Orders     []Order `json:"orders"`
	Total      int     `json:"total"`
	Page       int     `json:"page"`
	Limit      int     `json:"limit"`
	TotalPages int     `json:"totalPages"`
}

// AdminOverview metrics and summary data for the operational dashboard.
type AdminOverview struct {
	PendingOrdersCount     int                 `json:"pendingOrdersCount"`
	DispatchingOrdersCount int                 `json:"dispatchingOrdersCount"`
	CompletedOrdersCount   int                 `json:"completedOrdersCount"`
	TotalOrdersCount       int                 `json:"totalOrdersCount"`
	TotalRevenue           int64               `json:"totalRevenue"`
	RevenueB2BPercent      float64             `json:"revenueB2BPercent"`
	OnTimeDeliveryRate     float64             `json:"onTimeDeliveryRate"`
	FitmentAccuracy        float64             `json:"fitmentAccuracy"`
	RecentOrders           []Order             `json:"recentOrders"`
	RevenueChart           []DailyRevenueItem  `json:"revenueChart"`
	CategoryShares         []CategoryShareItem `json:"categoryShares"`
}

// Coupon represents a promotional discount code managed by administrators.
type Coupon struct {
	ShopName       string     `json:"shop_name,omitempty"`
	ID             uuid.UUID  `json:"id"`
	Code           string     `json:"code"`
	Description    string     `json:"description"`
	DiscountType   string     `json:"discount_type"`
	DiscountValue  int64      `json:"discount_value"`
	MaxDiscount    int64      `json:"max_discount"`
	MinOrderAmount int64      `json:"min_order_amount"`
	UsageLimit     int        `json:"usage_limit"`
	UsedCount      int        `json:"used_count"`
	StartsAt       *time.Time `json:"starts_at,omitempty"`
	ExpiresAt      *time.Time `json:"expires_at,omitempty"`
	IsActive       bool       `json:"is_active"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

// UpsertCouponInput defines payload for creating or updating a coupon code.
type UpsertCouponInput struct {
	Code           string     `json:"code"`
	Description    string     `json:"description"`
	DiscountType   string     `json:"discount_type"`
	DiscountValue  int64      `json:"discount_value"`
	MaxDiscount    int64      `json:"max_discount"`
	MinOrderAmount int64      `json:"min_order_amount"`
	UsageLimit     int        `json:"usage_limit"`
	StartsAt       *time.Time `json:"starts_at,omitempty"`
	ExpiresAt      *time.Time `json:"expires_at,omitempty"`
	IsActive       bool       `json:"is_active"`
}

// ValidateCouponInput defines payload for checking a coupon against an order subtotal.
type ValidateCouponInput struct {
	Code     string                 `json:"code"`
	Subtotal int64                  `json:"subtotal"`
	Items    []CreateOrderItemInput `json:"items"`
}

// ValidateCouponResult returns the computed discount when a coupon is valid.
type ValidateCouponResult struct {
	Valid          bool    `json:"valid"`
	DiscountAmount int64   `json:"discount_amount"`
	Coupon         *Coupon `json:"coupon,omitempty"`
	Message        string  `json:"message,omitempty"`
}
