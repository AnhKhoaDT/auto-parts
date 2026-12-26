package quote

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler processes HTTP traffic for quote request submission and admin fulfillment.
type Handler struct {
	svc   *Service
	audit *audit.Service
}

// NewHandler initializes quote HTTP handler.
func NewHandler(svc *Service, auditSvc ...*audit.Service) *Handler {
	h := &Handler{svc: svc}
	if len(auditSvc) > 0 {
		h.audit = auditSvc[0]
	}
	return h
}

// RegisterRoutes wires public and customer quote endpoints into router.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, optionalAuth func(http.Handler) http.Handler) {
	r.With(httpx.RateLimit(5, time.Minute), optionalAuth).Post("/quotes", h.CreateQuoteRequest)
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/quotes/my", h.ListMyQuotes)
	})
}

// RegisterAdminRoutes wires admin quote management endpoints with RBAC protection.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(ar chi.Router) {
		ar.Use(authMiddleware)
		ar.Get("/quotes", h.AdminListQuotes)
		ar.Patch("/quotes/{id}/status", h.AdminUpdateQuoteStatus)
	})
}

// CreateQuoteRequest receives multipart quote submission with optional images.
func (h *Handler) CreateQuoteRequest(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 50<<20)
	if err := r.ParseMultipartForm(50 << 20); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httpx.Error(w, http.StatusRequestEntityTooLarge, "FILE_TOO_LARGE", "Maximum upload size is 50MB")
			return
		}
		httpx.Error(w, http.StatusBadRequest, "INVALID_FORM", "Expected a multipart/form-data body")
		return
	}
	input := CreateQuoteInput{
		GarageName:  strings.TrimSpace(r.FormValue("garage_name")),
		Phone:       strings.TrimSpace(r.FormValue("phone")),
		VehicleInfo: strings.TrimSpace(r.FormValue("vehicle_info")),
		PartList:    strings.TrimSpace(r.FormValue("part_list")),
		IsUrgent:    r.FormValue("is_urgent") == "true" || r.FormValue("is_urgent") == "1",
	}
	var userID *uuid.UUID
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		userID = &actor.ID
	}
	fileHeaders := r.MultipartForm.File["images"]
	if len(fileHeaders) > 10 {
		fileHeaders = fileHeaders[:10]
	}
	q, err := h.svc.CreateQuoteRequest(r.Context(), input, fileHeaders, userID)
	if err != nil {
		if errors.Is(err, ErrEmptyQuoteFields) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrUnsupportedImage) {
			httpx.Error(w, http.StatusBadRequest, "UNSUPPORTED_MEDIA", err.Error())
			return
		}
		log.Printf("quote: create request failed: %v", err)
		if errors.Is(err, ErrImageUpload) {
			httpx.Error(w, http.StatusBadGateway, "UPLOAD_FAILED", ErrImageUpload.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not create quote request")
		return
	}
	h.audit.Record(r, "QUOTE_CREATE", "QUOTE", q.ID.String())
	httpx.JSON(w, http.StatusCreated, map[string]any{"quote": q})
}

// ListMyQuotes returns quote request history for the authenticated user.
func (h *Handler) ListMyQuotes(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	quotes, err := h.svc.ListUserQuotes(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not fetch quotes")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"quotes": quotes})
}

// AdminListQuotes fetches paginated quote requests for admin dashboard.
func (h *Handler) AdminListQuotes(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	status := r.URL.Query().Get("status")
	search := r.URL.Query().Get("search")
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	res, err := h.svc.ListAdminQuotes(r.Context(), status, search, page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not fetch quotes")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminUpdateQuoteStatus transitions quote state and stores optional reply.
func (h *Handler) AdminUpdateQuoteStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid quote UUID")
		return
	}
	var input UpdateQuoteStatusInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	if err := h.svc.UpdateQuoteStatus(r.Context(), id, input); err != nil {
		if errors.Is(err, ErrInvalidStatus) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_STATUS", err.Error())
			return
		}
		if errors.Is(err, ErrQuoteNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
			return
		}
		log.Printf("quote: update status failed for %s: %v", id, err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update quote status")
		return
	}
	h.audit.Record(r, "QUOTE_STATUS_UPDATE", "QUOTE", chi.URLParam(r, "id"))
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}
