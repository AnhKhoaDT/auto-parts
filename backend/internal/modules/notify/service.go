package notify

import (
	"context"
	"fmt"
	"log/slog"

	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
)

// Admin rows store finished Vietnamese text, so status codes are translated before saving.
var statusLabels = map[string]string{
	"DANG_XU_LY": "Đang xử lý", "DANG_GIAO_2H": "Đang giao", "HOAN_THANH": "Hoàn thành", "DA_HUY": "Đã huỷ",
}

func statusLabel(status string) string {
	if label, ok := statusLabels[status]; ok {
		return label
	}
	return status
}

// Store is the persistence the notification rules need.
type Store interface {
	Order(ctx context.Context, code string) (Order, error)
	LowStock(ctx context.Context, code string) ([]map[string]any, error)
	ProductOwner(ctx context.Context, productID uuid.UUID) (uuid.UUID, *uuid.UUID, string, error)
	Add(ctx context.Context, userID uuid.UUID, audience, kind string, data map[string]any) error
	AddAdmin(ctx context.Context, title, message, tab string) error
	List(ctx context.Context, userID uuid.UUID, audience string) ([]Notification, error)
	SetRead(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error
	Delete(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error
}

// Pusher tells open tabs to reload their bell.
type Pusher interface {
	PublishNotification(userID, sellerID uuid.UUID, admin bool)
}

// Service decides who hears about what. A failed notification is logged and never fails the business action.
type Service struct {
	store Store
	push  Pusher
}

func NewService(store Store, push Pusher) *Service {
	return &Service{store: store, push: push}
}

func report(err error) {
	if err != nil {
		slog.Error("notification", "error", err)
	}
}

func (s *Service) toSeller(ctx context.Context, owner *uuid.UUID, sellerID uuid.UUID, kind string, data map[string]any) {
	if owner == nil {
		return
	}
	report(s.store.Add(ctx, *owner, authz.AudienceSeller, kind, data))
	s.push.PublishNotification(uuid.Nil, sellerID, false)
}

func (s *Service) toCustomer(ctx context.Context, customer *uuid.UUID, kind string, data map[string]any) {
	if customer == nil || *customer == uuid.Nil {
		return
	}
	report(s.store.Add(ctx, *customer, authz.AudienceWeb, kind, data))
	s.push.PublishNotification(*customer, uuid.Nil, false)
}

// OrderCreated tells the shop and the admin team, and warns the shop about low stock.
func (s *Service) OrderCreated(ctx context.Context, code string) {
	o, err := s.store.Order(ctx, code)
	if err != nil {
		report(err)
		return
	}
	s.toSeller(ctx, o.OwnerID, o.SellerID, "order_new", map[string]any{"code": o.Code, "total": o.Total})
	low, err := s.store.LowStock(ctx, code)
	report(err)
	for _, product := range low {
		s.toSeller(ctx, o.OwnerID, o.SellerID, "low_stock", product)
	}
	report(s.store.AddAdmin(ctx, "Đơn hàng mới", fmt.Sprintf("Đơn %s vừa được đặt.", o.Code), "orders"))
	s.push.PublishNotification(uuid.Nil, uuid.Nil, true)
}

// OrderStatusChanged tells the customer, and the shop unless the shop made the change.
func (s *Service) OrderStatusChanged(ctx context.Context, code, actor string) {
	o, err := s.store.Order(ctx, code)
	if err != nil {
		report(err)
		return
	}
	data := map[string]any{"code": o.Code, "status": o.Status}
	s.toCustomer(ctx, o.CustomerID, "order_status", data)
	if actor != authz.AudienceSeller {
		s.toSeller(ctx, o.OwnerID, o.SellerID, "order_status", data)
		return
	}
	report(s.store.AddAdmin(ctx, "Shop cập nhật đơn", fmt.Sprintf("Đơn %s chuyển sang: %s.", o.Code, statusLabel(o.Status)), "orders"))
	s.push.PublishNotification(uuid.Nil, uuid.Nil, true)
}

// TransferReported asks the shop and the admin team to confirm the money arrived.
func (s *Service) TransferReported(ctx context.Context, code string) {
	o, err := s.store.Order(ctx, code)
	if err != nil {
		report(err)
		return
	}
	s.toSeller(ctx, o.OwnerID, o.SellerID, "transfer_reported", map[string]any{"code": o.Code, "total": o.Total})
	report(s.store.AddAdmin(ctx, "Khách báo đã chuyển khoản", fmt.Sprintf("Đơn %s chờ xác nhận tiền về.", o.Code), "orders"))
	s.push.PublishNotification(uuid.Nil, uuid.Nil, true)
}

// ReviewCreated tells the shop that owns the reviewed product.
func (s *Service) ReviewCreated(ctx context.Context, productID uuid.UUID, rating int) {
	sellerID, owner, name, err := s.store.ProductOwner(ctx, productID)
	if err != nil {
		report(err)
		return
	}
	s.toSeller(ctx, owner, sellerID, "review_new", map[string]any{"name": name, "rating": rating})
}

// QuoteReplied tells the customer that a price is waiting.
func (s *Service) QuoteReplied(ctx context.Context, userID uuid.UUID, code string) {
	s.toCustomer(ctx, &userID, "quote_reply", map[string]any{"code": code})
}

// ShopStatusChanged reaches the Seller Center and the storefront, since a blocked shop cannot open the former.
func (s *Service) ShopStatusChanged(ctx context.Context, owner *uuid.UUID, sellerID uuid.UUID, shop, status string) {
	data := map[string]any{"shop": shop, "status": status}
	s.toSeller(ctx, owner, sellerID, "shop_status", data)
	s.toCustomer(ctx, owner, "shop_status", data)
}

func (s *Service) List(ctx context.Context, userID uuid.UUID, audience string) ([]Notification, error) {
	return s.store.List(ctx, userID, audience)
}

func (s *Service) SetRead(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error {
	return s.store.SetRead(ctx, userID, audience, id)
}

func (s *Service) Delete(ctx context.Context, userID uuid.UUID, audience string, id *uuid.UUID) error {
	return s.store.Delete(ctx, userID, audience, id)
}
