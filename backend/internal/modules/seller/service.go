package seller

import (
	"context"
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
}

// Service implements business rules for seller onboarding and portal management.
type Service struct {
	repo   Store
	audit  *audit.Service
	mailer NotificationMailer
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
	return s.repo.Apply(ctx, userID, in)
}

func (s *Service) GetByUserID(ctx context.Context, userID uuid.UUID) (*Seller, error) {
	return s.repo.GetByUserID(ctx, userID)
}

func (s *Service) LookupApprovedSellerID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	return s.repo.LookupApprovedSellerID(ctx, userID)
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
	return s.repo.UpdateSellerOrderStatus(ctx, sellerID, code, status)
}
