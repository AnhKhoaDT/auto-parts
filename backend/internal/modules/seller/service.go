package seller

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"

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
	UpdateStatus(ctx context.Context, sellerID uuid.UUID, newStatus, reason string) (*Seller, string, error)
	SubmissionState(ctx context.Context, sellerID uuid.UUID) (bool, bool, string, error)
	ApplyFeeChange(ctx context.Context, sellerID *uuid.UUID, change func() error) ([]FeeState, error)
	ListSellerProducts(ctx context.Context, sellerID uuid.UUID) ([]SellerProduct, error)
	CreateSellerProduct(ctx context.Context, sellerID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error)
	UpdateSellerProduct(ctx context.Context, sellerID, productID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error)
	DeleteSellerProduct(ctx context.Context, sellerID, productID uuid.UUID) error
	ListSellerOrders(ctx context.Context, sellerID uuid.UUID, f OrderFilter) (*SellerOrderPage, error)
	GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error)
	SellerOrderSummary(ctx context.Context, sellerID uuid.UUID) (*SellerOrderSummary, error)
	UpdateCommissionRate(ctx context.Context, sellerID uuid.UUID, rate float64) (*Seller, error)
	GenerateStatements(ctx context.Context, month string, start time.Time) error
	ListStatements(ctx context.Context, month string, sellerID *uuid.UUID) ([]FeeStatement, error)
	MarkStatementPaid(ctx context.Context, id, adminID uuid.UUID, currentMonth string) error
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
	recordConsent func(ctx context.Context, userID uuid.UUID) error
	newAccount    func(ctx context.Context, email string) error

	repo   Store
	audit  *audit.Service
	mailer NotificationMailer

	portalURL string
	onEvent   SellerEventHook

	transition OrderTransition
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
func (s *Service) SetMailer(m NotificationMailer, portalURL string) {
	s.mailer, s.portalURL = m, portalURL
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
		actor, _ := authz.GetActor(ctx) // only for the email shown to admins
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &userID,
			ActorEmail:  actor.Email,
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

func (s *Service) UpdateStatus(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID, status, reason string) (*Seller, error) {
	normalized := strings.ToUpper(strings.TrimSpace(status))
	if !isValidApprovalStatus(normalized) {
		return nil, fmt.Errorf("%w: invalid approval status", ErrInvalidInput)
	}
	reason = strings.TrimSpace(reason)
	punitive := normalized == StatusRejected || normalized == StatusSuspended
	if punitive && (reason == "" || utf8.RuneCountInString(reason) > 500) {
		return nil, fmt.Errorf("%w: a reason is required", ErrInvalidInput)
	}
	if !punitive {
		reason = ""
	}
	updated, ownerEmail, err := s.repo.UpdateStatus(ctx, sellerID, normalized, reason)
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
	if s.mailer != nil && s.mailer.IsConfigured() && ownerEmail != "" && (normalized == StatusApproved || punitive) {
		subject, body := approvalMail(updated.ShopName, normalized, ownerEmail, s.portalURL, reason)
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
	if err := s.CanSubmitProducts(ctx, sellerID); err != nil {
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

func (s *Service) UpdateCommissionRate(ctx context.Context, actorID uuid.UUID, actorEmail string, sellerID uuid.UUID, rate float64) (*Seller, error) {
	if rate < 0 || rate > 50 {
		return nil, fmt.Errorf("%w: commission_rate must be between 0 and 50", ErrInvalidInput)
	}
	var updated *Seller
	notices, err := s.repo.ApplyFeeChange(ctx, &sellerID, func() (err error) {
		updated, err = s.repo.UpdateCommissionRate(ctx, sellerID, rate)
		return err
	})
	if err != nil {
		return nil, err
	}
	s.sendFeeNotices(notices)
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
	var updated *FeeSettings
	notices, err := s.repo.ApplyFeeChange(ctx, nil, func() (err error) {
		updated, err = s.repo.UpdateFeeSettings(ctx, in)
		return err
	})
	if err != nil {
		return nil, err
	}
	s.sendFeeNotices(notices)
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
				"free_trial_days":         updated.FreeTrialDays,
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
	var updated *SellerDetail
	notices, err := s.repo.ApplyFeeChange(ctx, &sellerID, func() (err error) {
		updated, err = s.repo.AdminUpdateSeller(ctx, sellerID, in)
		return err
	})
	if err != nil {
		return nil, err
	}
	s.sendFeeNotices(notices)
	if s.audit != nil {
		s.audit.Log(audit.CreateLogInput{
			ActorID:     &actorID,
			ActorEmail:  actorEmail,
			ActorRole:   "ADMIN",
			Action:      "SELLER_UPDATE",
			EntityType:  "SELLER",
			EntityID:    sellerID.String(),
			Description: "Updated seller profile: " + updated.ShopName,
			Metadata:    map[string]any{"shop_name": updated.ShopName, "fee_mode": updated.FeeMode, "commission_rate": updated.CommissionRate, "bank_code": updated.BankCode, "account_suffix": lastFour(updated.BankAccountNumber)},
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
