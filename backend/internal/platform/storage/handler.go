package storage

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"regexp"
	"strings"
	"time"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

var allowedMediaTypes = map[string]string{
	"image/jpeg":      "image",
	"image/png":       "image",
	"image/webp":      "image",
	"image/avif":      "image",
	"video/mp4":       "video",
	"video/webm":      "video",
	"video/quicktime": "video",
}

var mediaExtensions = map[string]string{
	"image/jpeg":      ".jpg",
	"image/png":       ".png",
	"image/webp":      ".webp",
	"image/avif":      ".avif",
	"video/mp4":       ".mp4",
	"video/webm":      ".webm",
	"video/quicktime": ".mov",
}

func safeExtensionForMIME(ct string) string {
	if ext, ok := mediaExtensions[ct]; ok {
		return ext
	}
	return ".bin"
}

var folderSegmentPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)

// SanitizeFolder normalizes an upload folder path and rejects traversal or invalid segments.
func SanitizeFolder(raw, fallback string) (string, error) {
	cleaned := strings.TrimSpace(strings.ReplaceAll(raw, "\\", "/"))
	cleaned = strings.Trim(cleaned, "/")
	if cleaned == "" {
		return fallback, nil
	}
	parts := strings.Split(cleaned, "/")
	safeParts := make([]string, 0, len(parts))
	for _, p := range parts {
		if p == "" || p == "." || p == ".." || !folderSegmentPattern.MatchString(p) {
			return "", fmt.Errorf("invalid folder segment")
		}
		safeParts = append(safeParts, p)
	}
	return strings.Join(safeParts, "/"), nil
}

// DetectMediaType inspects magic bytes rather than trusting the client Content-Type header.
func DetectMediaType(file multipart.File) (io.Reader, string, string, error) {
	sniff := make([]byte, 512)
	n, err := file.Read(sniff)
	if err != nil && err != io.EOF {
		return nil, "", "", fmt.Errorf("read upload header: %w", err)
	}
	head := sniff[:n]
	detected := detectSignature(head)
	if detected == "" {
		detected = strings.Split(http.DetectContentType(head), ";")[0]
	}
	mediaKind, ok := allowedMediaTypes[detected]
	if !ok {
		return nil, "", "", fmt.Errorf("unsupported media type: %s", detected)
	}
	reader := io.MultiReader(bytes.NewReader(head), file)
	return reader, detected, mediaKind, nil
}

func detectSignature(b []byte) string {
	if len(b) >= 12 && bytes.Equal(b[4:8], []byte("ftyp")) {
		brand := string(b[8:12])
		if brand == "avif" || brand == "avis" {
			return "image/avif"
		}
		if brand == "qt  " {
			return "video/quicktime"
		}
		return "video/mp4"
	}
	if len(b) >= 4 && bytes.Equal(b[:4], []byte{0x1A, 0x45, 0xDF, 0xA3}) {
		return "video/webm"
	}
	return ""
}

// MediaHandler handles authenticated admin image & video uploads to R2 or Cloudinary.
type MediaHandler struct {
	r2         *R2Client
	cloudinary *CloudinaryClient
	audit      *audit.Service
}

// NewMediaHandler creates a media upload handler.
func NewMediaHandler(r2 *R2Client, cloudinary *CloudinaryClient, auditSvc *audit.Service) *MediaHandler {
	return &MediaHandler{r2: r2, cloudinary: cloudinary, audit: auditSvc}
}

// RegisterAdminRoutes mounts upload endpoints under /api/v1/admin.
func (h *MediaHandler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware)
		admin.Post("/upload", h.Upload)
		admin.Post("/upload/presign", h.Presign)
	})
}

// UploadSellerMedia stores authenticated seller assets under sellers/<seller_id>/.
func (h *MediaHandler) UploadSellerMedia(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller account required")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 20<<20)
	if err := r.ParseMultipartForm(20 << 20); err != nil {
		httpx.Error(w, http.StatusBadRequest, "FILE_TOO_LARGE", "Maximum file size is 20MB")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "MISSING_FILE", "Multipart field 'file' is required")
		return
	}
	defer file.Close()

	reader, ct, mediaKind, err := DetectMediaType(file)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", "Only JPG, PNG, WEBP, AVIF, MP4, WEBM, MOV are supported")
		return
	}

	folder := fmt.Sprintf("sellers/%s", sellerID.String())
	ext := safeExtensionForMIME(ct)
	objectKey := fmt.Sprintf("%s/%s-%s%s", folder, time.Now().Format("20060102"), uuid.New().String()[:8], ext)

	var uploadedURL, provider string
	if h.r2 != nil && h.r2.IsConfigured() {
		uploadedURL, err = h.r2.UploadObject(r.Context(), reader, objectKey, ct)
		provider = "cloudflare_r2"
	} else if h.cloudinary != nil && h.cloudinary.IsConfigured() && mediaKind == "image" {
		uploadedURL, err = h.cloudinary.UploadImage(r.Context(), reader, header.Filename, folder)
		provider = "cloudinary"
	} else {
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_STORAGE_NOT_CONFIGURED", "Storage is not configured")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusBadGateway, "UPLOAD_FAILED", err.Error())
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{
		"url":       uploadedURL,
		"mediaType": mediaKind,
		"provider":  provider,
	})
}

// UploadCustomerProof allows authenticated users to upload defect photos/videos (max 20MB) for RMA claims.
func (h *MediaHandler) UploadCustomerProof(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 20<<20)
	if err := r.ParseMultipartForm(20 << 20); err != nil {
		httpx.Error(w, http.StatusBadRequest, "FILE_TOO_LARGE", "Maximum file size is 20MB")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "MISSING_FILE", "Multipart field 'file' is required")
		return
	}
	defer file.Close()

	reader, ct, mediaKind, err := DetectMediaType(file)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", "Only JPG, PNG, WEBP, AVIF, MP4, WEBM, MOV are supported")
		return
	}

	ext := safeExtensionForMIME(ct)
	objectKey := fmt.Sprintf("rma-proof/%s-%s%s", time.Now().Format("20060102"), uuid.New().String()[:8], ext)

	var uploadedURL, provider string
	if h.r2 != nil && h.r2.IsConfigured() {
		uploadedURL, err = h.r2.UploadObject(r.Context(), reader, objectKey, ct)
		provider = "cloudflare_r2"
	} else if h.cloudinary != nil && h.cloudinary.IsConfigured() && mediaKind == "image" {
		uploadedURL, err = h.cloudinary.UploadImage(r.Context(), reader, header.Filename, "rma-proof")
		provider = "cloudinary"
	} else {
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_STORAGE_NOT_CONFIGURED", "Storage is not configured")
		return
	}

	if err != nil {
		httpx.Error(w, http.StatusBadGateway, "UPLOAD_FAILED", err.Error())
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{
		"url":       uploadedURL,
		"mediaType": mediaKind,
		"provider":  provider,
	})
}

// UploadChatImage stores one chat picture; callers are already authenticated by their portal routes.
func (h *MediaHandler) UploadChatImage(w http.ResponseWriter, r *http.Request) {
	// shortcut: R2 only, add Cloudinary if a deployment ever runs without R2.
	if h.r2 == nil || !h.r2.IsConfigured() {
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_STORAGE_NOT_CONFIGURED", "Storage is not configured")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 5<<20)
	file, _, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "FILE_TOO_LARGE", "An image of at most 5MB is required")
		return
	}
	defer file.Close()

	reader, ct, kind, err := DetectMediaType(file)
	if err != nil || kind != "image" {
		httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", "Only images are supported")
		return
	}
	url, err := h.r2.UploadObject(r.Context(), reader, "chat/"+uuid.NewString()+safeExtensionForMIME(ct), ct)
	if err != nil {
		slog.Error("chat image upload", "error", err)
		httpx.Error(w, http.StatusBadGateway, "UPLOAD_FAILED", "Could not store the image")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"url": url})
}

// Upload accepts multipart image or video files up to 50MB and stores them in R2 or Cloudinary.
func (h *MediaHandler) Upload(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 50<<20)
	if err := r.ParseMultipartForm(50 << 20); err != nil {
		httpx.Error(w, http.StatusBadRequest, "FILE_TOO_LARGE", "Maximum file size is 50MB")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "MISSING_FILE", "Multipart field 'file' is required")
		return
	}
	defer file.Close()

	reader, ct, mediaKind, err := DetectMediaType(file)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", "Only JPG, PNG, WEBP, AVIF, MP4, WEBM, MOV are supported")
		return
	}

	folder, err := SanitizeFolder(r.FormValue("folder"), "autoparts")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_FOLDER", "Upload folder contains invalid characters")
		return
	}

	ext := safeExtensionForMIME(ct)
	objectKey := fmt.Sprintf("%s/%s-%s%s", folder, time.Now().Format("20060102"), uuid.New().String()[:8], ext)

	var uploadedURL, provider string
	if h.r2 != nil && h.r2.IsConfigured() {
		uploadedURL, err = h.r2.UploadObject(r.Context(), reader, objectKey, ct)
		provider = "cloudflare_r2"
	} else if h.cloudinary != nil && h.cloudinary.IsConfigured() && mediaKind == "image" {
		uploadedURL, err = h.cloudinary.UploadImage(r.Context(), reader, header.Filename, folder)
		provider = "cloudinary"
	} else {
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_STORAGE_NOT_CONFIGURED", "Cloudflare R2 or Cloudinary credentials are not configured in backend .env")
		return
	}

	if err != nil {
		httpx.Error(w, http.StatusBadGateway, "UPLOAD_FAILED", err.Error())
		return
	}

	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "MEDIA_UPLOAD", EntityType: "SYSTEM", EntityID: objectKey,
			Description: "Uploaded " + mediaKind + " via " + provider,
			Metadata:    map[string]any{"url": uploadedURL, "mediaType": mediaKind, "provider": provider},
			IPAddress:   r.RemoteAddr, Status: "SUCCESS",
		})
	}

	httpx.JSON(w, http.StatusOK, map[string]any{
		"url":       uploadedURL,
		"mediaType": mediaKind,
		"provider":  provider,
	})
}

// Presign issues a short-lived Cloudflare R2 PUT URL for large direct browser video uploads.
func (h *MediaHandler) Presign(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	if h.r2 == nil || !h.r2.IsConfigured() {
		httpx.Error(w, http.StatusServiceUnavailable, "ERR_STORAGE_NOT_CONFIGURED", "Cloudflare R2 credentials are not configured in backend .env")
		return
	}

	var in struct {
		Filename    string `json:"filename"`
		ContentType string `json:"contentType"`
		Folder      string `json:"folder"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	if _, ok := allowedMediaTypes[in.ContentType]; !ok {
		httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", "Unsupported file content type")
		return
	}
	folder, err := SanitizeFolder(in.Folder, "autoparts")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_FOLDER", "Upload folder contains invalid characters")
		return
	}
	ext := safeExtensionForMIME(in.ContentType)
	objectKey := fmt.Sprintf("%s/%s-%s%s", folder, time.Now().Format("20060102"), uuid.New().String()[:8], ext)

	putURL, publicURL, err := h.r2.PresignPutObject(objectKey, in.ContentType, 10*time.Minute)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "PRESIGN_FAILED", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"uploadUrl": putURL,
		"publicUrl": publicURL,
		"key":       objectKey,
	})
}
