package quote

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"math/big"
	"mime/multipart"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/platform/storage"

	"github.com/google/uuid"
)

// ErrInvalidStatus is returned when an unknown quote status is provided.
var ErrInvalidStatus = errors.New("invalid quote status")

// ErrUnsupportedImage rejects a file whose bytes are not an image.
var ErrUnsupportedImage = errors.New("only JPG, PNG, WEBP and AVIF images are supported")

// ErrImageUpload reports that storage did not accept an image.
var ErrImageUpload = errors.New("could not store the images")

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
	onReplied  func(ctx context.Context, userID uuid.UUID, code string)
}

// SetRepliedHook registers a callback invoked after a signed-in customer quote is answered.
func (s *Service) SetRepliedHook(hook func(ctx context.Context, userID uuid.UUID, code string)) {
	s.onReplied = hook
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
	// Every file is checked before anything is stored.
	for _, fh := range fileHeaders {
		if err := withImage(fh, func(io.Reader, string) error { return nil }); err != nil {
			return nil, err
		}
	}
	code, err := s.generateCode()
	if err != nil {
		return nil, fmt.Errorf("generate quote code: %w", err)
	}
	imageURLs := make([]string, 0, len(fileHeaders))
	for _, fh := range fileHeaders {
		err := withImage(fh, func(r io.Reader, contentType string) error {
			url, err := s.uploadImage(ctx, r, contentType, fh.Filename)
			if err != nil {
				return fmt.Errorf("%w: %w", ErrImageUpload, err)
			}
			imageURLs = append(imageURLs, url)
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	return s.repo.CreateQuoteRequest(ctx, input, imageURLs, userID, code)
}

// withImage opens an upload and passes it on only when its bytes are really an image.
func withImage(fh *multipart.FileHeader, use func(r io.Reader, contentType string) error) error {
	f, err := fh.Open()
	if err != nil {
		return fmt.Errorf("open quote image: %w", err)
	}
	defer f.Close()
	r, contentType, kind, err := storage.DetectMediaType(f)
	if err != nil || kind != "image" {
		return ErrUnsupportedImage
	}
	return use(r, contentType)
}

func (s *Service) uploadImage(ctx context.Context, r io.Reader, contentType, filename string) (string, error) {
	switch {
	case s.r2 != nil && s.r2.IsConfigured():
		key := fmt.Sprintf("quotes/%s-%s.%s", time.Now().Format("20060102"), uuid.NewString()[:8], strings.TrimPrefix(contentType, "image/"))
		return s.r2.UploadObject(ctx, r, key, contentType)
	case s.cloudinary != nil && s.cloudinary.IsConfigured():
		return s.cloudinary.UploadImage(ctx, r, filename, "quotes")
	default:
		return "", errors.New("storage is not configured")
	}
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
	userID, code, err := s.repo.UpdateQuoteStatus(ctx, id, in.Status, in.AdminReply)
	if err == nil && in.Status == "REPLIED" && in.AdminReply != "" && userID != nil && s.onReplied != nil {
		s.onReplied(ctx, *userID, code)
	}
	return err
}

// generateCode creates QUOTE-<YEAR>-<RAND4> using crypto/rand.
func (s *Service) generateCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(9000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("QUOTE-%d-%d", time.Now().Year(), n.Int64()+1000), nil
}
