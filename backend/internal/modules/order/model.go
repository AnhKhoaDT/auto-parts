package order

import (
	"time"

	"github.com/google/uuid"
)

// OrderItem represents a line item in an automotive parts order.
type OrderItem struct {
	ID          uuid.UUID  `json:"id"`
	OrderID     uuid.UUID  `json:"order_id"`
	ProductID   *uuid.UUID `json:"product_id,omitempty"`
	ProductName string     `json:"name"`
	OEMNumber   string     `json:"oem"`
	Quantity    int        `json:"quantity"`
	UnitPrice   int64      `json:"price"`
	CreatedAt   time.Time  `json:"created_at"`
}

// Order represents an order placed by customer or garage with fulfillment tracking.
type Order struct {
	ID            uuid.UUID      `json:"id"`
	OrderCode     string         `json:"orderCode"`
	UserID        *uuid.UUID     `json:"user_id,omitempty"`
	CustomerName  string         `json:"customerName"`
	Phone         string         `json:"phone"`
	Address       string         `json:"address"`
	VINNote       string         `json:"vinNote"`
	TotalAmount   int64          `json:"totalAmount"`
	PaymentMethod string         `json:"paymentMethod"`
	Status        string         `json:"status"`
	VATInfo       map[string]any `json:"vatInfo,omitempty"`
	Items         []OrderItem    `json:"items"`
	CreatedAt     time.Time      `json:"createdAt"`
	UpdatedAt     time.Time      `json:"updatedAt"`
}

// CreateOrderItemInput defines payload for item in checkout request.
type CreateOrderItemInput struct {
	ProductID   *uuid.UUID `json:"product_id"`
	ProductName string     `json:"name"`
	OEMNumber   string     `json:"oem"`
	Quantity    int        `json:"quantity"`
	UnitPrice   int64      `json:"price"`
}

// CreateOrderInput defines validated fields needed to create an order.
type CreateOrderInput struct {
	CustomerName  string                 `json:"customerName"`
	Phone         string                 `json:"phone"`
	Address       string                 `json:"address"`
	VINNote       string                 `json:"vinNote"`
	PaymentMethod string                 `json:"paymentMethod"`
	TotalAmount   int64                  `json:"totalAmount"`
	Items         []CreateOrderItemInput `json:"items"`
	VATInfo       map[string]any         `json:"vatInfo"`
}

// UpdateOrderStatusInput carries new operational state for fulfillment.
type UpdateOrderStatusInput struct {
	Status string `json:"status"`
}

// DailyRevenueItem holds revenue and count for one day in the chart.
type DailyRevenueItem struct {
	DateLabel  string `json:"date"`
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
