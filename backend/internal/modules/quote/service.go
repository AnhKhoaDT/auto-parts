package quote

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"mime/multipart"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/platform/storage"

	"github.com/google/uuid"
)

// ErrInvalidStatus is returned when an unknown quote status is provided.
var ErrInvalidStatus = errors.New("invalid quote status")

// ErrQuoteNotFound is returned when the target quote UUID does not exist.
var ErrQuoteNotFound = errors.New("quote not found")

var validStatuses = map[string]bool{
	"PENDING": true,
	"REPLIED": true,
	"CLOSED":  true,
}

// Service coordinates quote submission and fulfillment business logic.
type Service struct {
	repo       *Repository
	r2         *storage.R2Client
	cloudinary *storage.CloudinaryClient
}

// NewService constructs a quote Service with repository and optional storage clients.
func NewService(repo *Repository, r2 *storage.R2Client, cloudinary *storage.CloudinaryClient) *Service {
	return &Service{repo: repo, r2: r2, cloudinary: cloudinary}
}

// CreateQuoteRequest validates input, uploads images, generates code, and persists the quote.
func (s *Service) CreateQuoteRequest(ctx context.Context, input CreateQuoteInput, fileHeaders []*multipart.FileHeader, userID *uuid.UUID) (*QuoteRequest, error) {
	if err := validateQuoteInput(&input); err != nil {
		return nil, err
	}
	code, err := s.generateCode()
	if err != nil {
		return nil, fmt.Errorf("generate quote code: %w", err)
	}
	imageURLs := make([]string, 0, len(fileHeaders))
	for _, fh := range fileHeaders {
		if fh == nil {
			continue
		}
		f, err := fh.Open()
		if err != nil {
			continue
		}
		ext := filepath.Ext(fh.Filename)
		objectKey := fmt.Sprintf("quotes/%s-%s%s", time.Now().Format("20060102"), uuid.New().String()[:8], ext)
		ct := fh.Header.Get("Content-Type")
		if ct == "" {
			ct = "image/jpeg"
		}
		var uploadedURL string
		if s.r2 != nil && s.r2.IsConfigured() {
			uploadedURL, err = s.r2.UploadObject(ctx, f, objectKey, ct)
		} else if s.cloudinary != nil && s.cloudinary.IsConfigured() {
			uploadedURL, err = s.cloudinary.UploadImage(ctx, f, fh.Filename, "quotes")
		}
		_ = f.Close()
		// Skip silently when storage is not configured or upload fails.
		if err == nil && uploadedURL != "" {
			imageURLs = append(imageURLs, uploadedURL)
		}
	}
	return s.repo.CreateQuoteRequest(ctx, input, imageURLs, userID, code)
}

// ListUserQuotes returns quote history for an authenticated user.
func (s *Service) ListUserQuotes(ctx context.Context, userID uuid.UUID) ([]QuoteRequest, error) {
	return s.repo.ListUserQuotes(ctx, userID)
}

// ListAdminQuotes returns paginated quote requests for the admin dashboard.
func (s *Service) ListAdminQuotes(ctx context.Context, status, search string, page, limit int) (*PaginatedQuotes, error) {
	return s.repo.ListAdminQuotes(ctx, status, search, page, limit)
}

// UpdateQuoteStatus transitions a quote after validating the target status.
func (s *Service) UpdateQuoteStatus(ctx context.Context, id uuid.UUID, in UpdateQuoteStatusInput) error {
	if !validStatuses[in.Status] {
		return ErrInvalidStatus
	}
	in.AdminReply = strings.TrimSpace(in.AdminReply)
	if utf8.RuneCountInString(in.AdminReply) > 2000 {
		return fmt.Errorf("%w: admin reply must be at most 2000 characters", ErrInvalidStatus)
	}
	return s.repo.UpdateQuoteStatus(ctx, id, in.Status, in.AdminReply)
}

// generateCode creates QUOTE-<YEAR>-<RAND4> using crypto/rand.
func (s *Service) generateCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(9000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("QUOTE-%d-%d", time.Now().Year(), n.Int64()+1000), nil
}
