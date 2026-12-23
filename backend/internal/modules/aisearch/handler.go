package aisearch

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes POST /api/v1/search/ai.
type Handler struct {
	service *Service
}

// NewHandler creates an aisearch Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{service: svc}
}

// RegisterRoutes mounts AI smart search with optional auth and rate limiting.
func (h *Handler) RegisterRoutes(r chi.Router, optionalAuth func(http.Handler) http.Handler) {
	limiter := httpx.RateLimit(20, time.Minute)
	r.With(optionalAuth, limiter).Post("/search/ai", h.Search)
}

func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var req SearchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}

	var userID *uuid.UUID
	ipHash := hashString(httpx.ExtractClientIP(r))
	subjectKey := "ip:" + ipHash
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		id := actor.ID
		userID = &id
		subjectKey = "user:" + id.String()
	}

	resp, err := h.service.Search(r.Context(), req, userID, subjectKey, ipHash)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "ERR_SEARCH_FAILED", "Failed to execute search")
		return
	}
	httpx.JSON(w, http.StatusOK, resp)
}

func hashString(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}
