package seller

import (
	"context"
	"errors"
	"fmt"
	"html"
	"log/slog"
	"strings"

	"autoparts-backend/internal/modules/audit"

	"github.com/google/uuid"
)

// NotificationMailer sends transactional seller approval/rejection emails.
type NotificationMailer interface {
	IsConfigured() bool
	SendNotification(toEmail, subject, htmlBody string) error
}

// Store defines data access operations required by Service.
type Store interface {
	Apply(ctx context.Context, userID uuid.UUID, in ApplySellerInput) (*Seller, error)
	GetByUserID(ctx context.Context, userID uuid.UUID) (*Seller, error)
	ActiveCredentials(ctx context.Context, email string) (uuid.UUID, string, error)
	UpdateProfile(ctx context.Context, sellerID uuid.UUID, in ApplySellerInput) error
	LookupApprovedSellerID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error)
	GetPublicBySlug(ctx context.Context, shopSlug string) (*PublicShopResponse, error)
	ListAdmin(ctx context.Context, status string) ([]Seller, error)
	UpdateStatus(ctx context.Context, sellerID uuid.UUID, newStatus string) (*Seller, string, error)
	ListSellerProducts(ctx context.Context, sellerID uuid.UUID) ([]SellerProduct, error)
	CreateSellerProduct(ctx context.Context, sellerID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error)
	UpdateSellerProduct(ctx context.Context, sellerID, productID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error)
	DeleteSellerProduct(ctx context.Context, sellerID, productID uuid.UUID) error
	ListSellerOrders(ctx context.Context, sellerID uuid.UUID, status string) ([]SellerOrder, error)
	GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error)
	UpdateSellerOrderStatus(ctx context.Context, sellerID uuid.UUID, code, newStatus string) (*SellerOrder, error)
	UpdateCommissionRate(ctx context.Context, sellerID uuid.UUID, rate float64) (*Seller, error)
	ListSellerCoupons(ctx context.Context, sellerID uuid.UUID) ([]SellerCoupon, error)
	CreateSellerCoupon(ctx context.Context, sellerID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error)
	UpdateSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error)
	DeleteSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID) error
	GetFeeSettings(ctx context.Context) (*FeeSettings, error)
	UpdateFeeSettings(ctx context.Context, in UpdateFeeSettingsInput) (*FeeSettings, error)
	GetSellerDetail(ctx context.Context, sellerID uuid.UUID) (*SellerDetail, error)
	AdminUpdateSeller(ctx context.Context, sellerID uuid.UUID, in AdminUpdateSellerInput) (*SellerDetail, error)
	DeleteSeller(ctx context.Context, sellerID uuid.UUID) (*Seller, error)
	RegisterWithAccount(ctx context.Context, in RegisterSellerInput, passwordHash string) (*Seller, error)
}

// SellerEventHook broadcasts seller onboarding and approval events to notifications/SSE.
type SellerEventHook func(ctx context.Context, eventType string, s *Seller)

// Service implements business rules for seller onboarding and portal management.
type Service struct {
	repo    Store
	audit   *audit.Service
	mailer  NotificationMailer
	onEvent SellerEventHook

	onOrderStatus func(ctx context.Context, code string)
}

// SetOrderStatusHook registers a callback invoked after a shop moves its order.
func (s *Service) SetOrderStatusHook(hook func(ctx context.Context, code string)) {
	s.onOrderStatus = hook
}

// SetEventHook attaches an optional realtime notification callback.
func (s *Service) SetEventHook(hook SellerEventHook) {
	s.onEvent = hook
}

// NewService constructs a seller Service.
func NewService(repo Store, auditSvc *audit.Service) *Service {
	return &Service{repo: repo, audit: auditSvc}
}

// SetMailer attaches an optional SMTP mailer for approval notifications.
func (s *Service) SetMailer(m NotificationMailer) {
	s.mailer = m
}

func (s *Service) Apply(ctx context.Context, userID uuid.UUID, in ApplySellerInput) (*Seller, error) {
	if err := validateApplyInput(&in); err != nil {
		return nil, err
	}
	created, err := s.repo.Apply(ctx, userID, in)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &userID,
			ActorRole:   "CUSTOMER",
			Action:      "SELLER_APPLY",
			EntityType:  "SELLER",
			EntityID:    created.ID.String(),
			Description: "New seller application: " + created.ShopName,
			Metadata:    map[string]any{"shop_name": created.ShopName},
			Status:      "SUCCESS",
		})
	}
	if s.onEvent != nil {
		s.onEvent(ctx, "APPLIED", created)
	}
	return created, nil
}

func (s *Service) GetByUserID(ctx context.Context, userID uuid.UUID) (*Seller, error) {
	return s.repo.GetByUserID(ctx, userID)
}

func (s *Service) LookupApprovedSellerID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	return s.repo.LookupApprovedSellerID(ctx, userID)
}

// ApprovalStatus reports the shop state of an account, empty when it never applied.
func (s *Service) ApprovalStatus(ctx context.Context, userID uuid.UUID) (string, error) {
	shop, err := s.repo.GetByUserID(ctx, userID)
	if errors.Is(err, ErrNotFound) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return shop.ApprovalStatus, nil
}

func (s *Service) GetPublicBySlug(ctx context.Context, shopSlug string) (*PublicShopResponse, error) {
	if strings.TrimSpace(shopSlug) == "" {
		return nil, ErrNotFound
	}
	return s.repo.GetPublicBySlug(ctx, shopSlug)
}

func (s *Service) ListAdmin(ctx context.Context, status string) ([]Seller, error) {
	return s.repo.ListAdmin(ctx, status)
}

func (s *Service) UpdateStatus(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID, status string) (*Seller, error) {
	normalized := strings.ToUpper(strings.TrimSpace(status))
	if !isValidApprovalStatus(normalized) {
		return nil, fmt.Errorf("%w: invalid approval status", ErrInvalidInput)
	}
	updated, ownerEmail, err := s.repo.UpdateStatus(ctx, sellerID, normalized)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "SELLER_STATUS_UPDATE",
			EntityType:  "SELLER",
			EntityID:    updated.ID.String(),
			Description: "Updated seller status to " + normalized,
			Metadata:    map[string]any{"status": normalized, "shop_name": updated.ShopName},
			Status:      "SUCCESS",
		})
	}
	if s.mailer != nil && s.mailer.IsConfigured() && ownerEmail != "" && (normalized == StatusApproved || normalized == StatusRejected) {
		subject := "Cập nhật hồ sơ gian hàng - Phụ Tùng Ô Tô KV"
		body := fmt.Sprintf(`<p>Xin chào,</p><p>Hồ sơ gian hàng <b>%s</b> đã chuyển sang trạng thái: <b>%s</b>.</p>`, html.EscapeString(updated.ShopName), html.EscapeString(normalized))
		if mailErr := s.mailer.SendNotification(ownerEmail, subject, body); mailErr != nil {
			slog.Warn("failed to send seller status email", "seller_id", updated.ID, "error", mailErr)
		}
	}
	if s.onEvent != nil {
		s.onEvent(ctx, "STATUS_CHANGED", updated)
	}
	return updated, nil
}

func (s *Service) ListProducts(ctx context.Context, sellerID uuid.UUID) ([]SellerProduct, error) {
	return s.repo.ListSellerProducts(ctx, sellerID)
}

func (s *Service) CreateProduct(ctx context.Context, sellerID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	if err := validateProductInput(&in); err != nil {
		return nil, err
	}
	return s.repo.CreateSellerProduct(ctx, sellerID, in)
}

func (s *Service) UpdateProduct(ctx context.Context, sellerID, productID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	if err := validateProductInput(&in); err != nil {
		return nil, err
	}
	return s.repo.UpdateSellerProduct(ctx, sellerID, productID, in)
}

func (s *Service) DeleteProduct(ctx context.Context, sellerID, productID uuid.UUID) error {
	return s.repo.DeleteSellerProduct(ctx, sellerID, productID)
}

func (s *Service) ListOrders(ctx context.Context, sellerID uuid.UUID, status string) ([]SellerOrder, error) {
	return s.repo.ListSellerOrders(ctx, sellerID, status)
}

func (s *Service) GetOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	return s.repo.GetSellerOrderByCode(ctx, sellerID, code)
}

func (s *Service) UpdateOrderStatus(ctx context.Context, sellerID uuid.UUID, code, status string) (*SellerOrder, error) {
	updated, err := s.repo.UpdateSellerOrderStatus(ctx, sellerID, code, status)
	if err == nil && s.onOrderStatus != nil {
		s.onOrderStatus(ctx, code)
	}
	return updated, err
}

func (s *Service) UpdateCommissionRate(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID, rate float64) (*Seller, error) {
	if rate < 0 || rate > 50 {
		return nil, fmt.Errorf("%w: commission_rate must be between 0 and 50", ErrInvalidInput)
	}
	updated, err := s.repo.UpdateCommissionRate(ctx, sellerID, rate)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "SELLER_COMMISSION_UPDATE",
			EntityType:  "SELLER",
			EntityID:    updated.ID.String(),
			Description: fmt.Sprintf("Updated commission rate to %.2f%%", rate),
			Metadata:    map[string]any{"commission_rate": rate, "shop_name": updated.ShopName},
			Status:      "SUCCESS",
		})
	}
	return updated, nil
}

func (s *Service) ListCoupons(ctx context.Context, sellerID uuid.UUID) ([]SellerCoupon, error) {
	return s.repo.ListSellerCoupons(ctx, sellerID)
}

func (s *Service) CreateCoupon(ctx context.Context, sellerID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	if err := validateCouponInput(&in); err != nil {
		return nil, err
	}
	return s.repo.CreateSellerCoupon(ctx, sellerID, in)
}

func (s *Service) UpdateCoupon(ctx context.Context, sellerID, couponID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	if err := validateCouponInput(&in); err != nil {
		return nil, err
	}
	return s.repo.UpdateSellerCoupon(ctx, sellerID, couponID, in)
}

func (s *Service) DeleteCoupon(ctx context.Context, sellerID, couponID uuid.UUID) error {
	return s.repo.DeleteSellerCoupon(ctx, sellerID, couponID)
}

func (s *Service) GetFeeSettings(ctx context.Context) (*FeeSettings, error) {
	return s.repo.GetFeeSettings(ctx)
}

func (s *Service) UpdateFeeSettings(ctx context.Context, actorID uuid.UUID, actorEmail string, in UpdateFeeSettingsInput) (*FeeSettings, error) {
	if err := validateFeeSettings(&in); err != nil {
		return nil, err
	}
	updated, err := s.repo.UpdateFeeSettings(ctx, in)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "PLATFORM_FEE_SETTINGS_UPDATE",
			EntityType:  "SYSTEM",
			EntityID:    "platform_fee_settings",
			Description: "Updated global seller fee settings to " + updated.FeeMode,
			Metadata: map[string]any{
				"fee_mode":                updated.FeeMode,
				"default_commission_rate": updated.DefaultCommissionRate,
				"default_monthly_fee":     updated.DefaultMonthlyFee,
			},
			Status: "SUCCESS",
		})
	}
	return updated, nil
}

func (s *Service) GetSellerDetail(ctx context.Context, sellerID uuid.UUID) (*SellerDetail, error) {
	return s.repo.GetSellerDetail(ctx, sellerID)
}

func (s *Service) AdminUpdateSeller(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID, in AdminUpdateSellerInput) (*SellerDetail, error) {
	updated, err := s.repo.AdminUpdateSeller(ctx, sellerID, in)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "SELLER_UPDATE",
			EntityType:  "SELLER",
			EntityID:    sellerID.String(),
			Description: "Updated seller profile: " + updated.ShopName,
			Metadata:    map[string]any{"shop_name": updated.ShopName, "fee_mode": updated.FeeMode, "commission_rate": updated.CommissionRate},
			Status:      "SUCCESS",
		})
	}
	return updated, nil
}

func (s *Service) DeleteSeller(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID) error {
	deleted, err := s.repo.DeleteSeller(ctx, sellerID)
	if err != nil {
		return err
	}
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "SELLER_DELETE",
			EntityType:  "SELLER",
			EntityID:    sellerID.String(),
			Description: "Deleted seller: " + deleted.ShopName,
			Metadata:    map[string]any{"code": deleted.Code, "shop_name": deleted.ShopName},
			Status:      "SUCCESS",
		})
	}
	if s.onEvent != nil {
		s.onEvent(ctx, "DELETED", deleted)
	}
	return nil
}
