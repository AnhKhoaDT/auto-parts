package warranty

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes HTTP endpoints for QR warranty lookup, activation, and RMA claims.
type Handler struct {
	svc *Service
}

// NewHandler constructs a warranty Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts customer & public warranty endpoints under /api/v1.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware, optionalAuth func(http.Handler) http.Handler) {
	warrantyLimiter := httpx.RateLimit(20, time.Minute)
	r.With(optionalAuth, warrantyLimiter).Get("/warranties/lookup", h.Lookup)
	r.With(warrantyLimiter, optionalAuth).Post("/warranties/{code}/activate", h.Activate)
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/warranties/my", h.ListMyWarranties)
		cr.Get("/warranties/claims/my", h.ListMyClaims)
		cr.With(warrantyLimiter).Post("/warranties/{code}/claims", h.CreateClaim)
		cr.With(warrantyLimiter).Post("/warranties/claims/{rmaCode}/inbound-tracking", h.SubmitInboundTracking)
		cr.With(warrantyLimiter).Post("/warranties/claims/{rmaCode}/quote-decision", h.SubmitQuoteDecision)
		cr.With(warrantyLimiter).Post("/warranties/claims/{rmaCode}/resubmit", h.ResubmitClaim)
		cr.Get("/warranties/claims/{rmaCode}/history", h.GetClaimHistory)
	})
}

// RegisterAdminRoutes mounts RMA management endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware)
		admin.Get("/warranties", h.AdminListWarranties)
		admin.Patch("/warranties/{id}/status", h.AdminUpdateWarrantyStatus)
		admin.Delete("/warranties/{id}", h.AdminDeleteWarranty)
		admin.Get("/warranties/claims", h.AdminListClaims)
		admin.Get("/warranties/claims/{id}/history", h.AdminGetClaimHistory)
		admin.Patch("/warranties/claims/{id}/status", h.AdminUpdateClaimStatus)
	})
}

// Lookup searches warranties by warranty_code or order_code, masking PII for non-owners.
func (h *Handler) Lookup(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	var viewer *authz.Actor
	if actor, err := authz.GetActor(r.Context()); err == nil {
		viewer = &actor
	}
	list, err := h.svc.Lookup(r.Context(), code, viewer)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not lookup warranties")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranties": list})
}

// ListMyWarranties returns all warranties from the authenticated user's orders.
func (h *Handler) ListMyWarranties(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	list, err := h.svc.ListByUser(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load warranties")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranties": list})
}

// Activate activates a PENDING warranty record with installation details.
func (h *Handler) Activate(w http.ResponseWriter, r *http.Request) {
	code := chi.URLParam(r, "code")
	var in ActivateInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	res, err := h.svc.Activate(r.Context(), code, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ACTIVATE_FAILED", err.Error())
		return
	}
	h.svc.audit.Record(r, "WARRANTY_ACTIVATE", "WARRANTY", code)
	httpx.JSON(w, http.StatusOK, map[string]any{"warranty": res})
}

// CreateClaim submits a new RMA ticket for an ACTIVE warranty owned by the caller.
func (h *Handler) CreateClaim(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	code := chi.URLParam(r, "code")
	var in CreateClaimInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	claim, err := h.svc.CreateClaim(r.Context(), code, actor, in, r.RemoteAddr)
	if err != nil {
		writeClaimError(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"claim": claim})
}

// ListMyClaims returns all RMA tickets belonging to the authenticated user.
func (h *Handler) ListMyClaims(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	list, err := h.svc.ListClaimsByUser(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load warranty claims")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"claims": list})
}

// SubmitInboundTracking attaches a return shipping tracking code to an approved RMA ticket.
func (h *Handler) SubmitInboundTracking(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	rmaCode := chi.URLParam(r, "rmaCode")
	var in InboundTrackingInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	claim, err := h.svc.SubmitInboundTracking(r.Context(), rmaCode, actor, in.TrackingCode, r.RemoteAddr)
	if err != nil {
		writeClaimError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"claim": claim})
}

// SubmitQuoteDecision records the customer's approval or rejection of a repair quote.
func (h *Handler) SubmitQuoteDecision(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	rmaCode := chi.URLParam(r, "rmaCode")
	var in QuoteDecisionInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	claim, err := h.svc.SubmitQuoteDecision(r.Context(), rmaCode, actor, in.Accept, r.RemoteAddr)
	if err != nil {
		writeClaimError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"claim": claim})
}

// AdminListWarranties returns all electronic warranty stickers enriched with customer info.
func (h *Handler) AdminListWarranties(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !(strings.EqualFold(actor.Role, "ADMIN") || shopScope(r.Context()) != nil) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	q := r.URL.Query()
	list, err := h.svc.ListAllWarrantiesAdmin(r.Context(), q.Get("status"), q.Get("search"))
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load warranties")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranties": list})
}

// AdminUpdateWarrantyStatus overrides a warranty sticker's status.
func (h *Handler) AdminUpdateWarrantyStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid warranty ID")
		return
	}
	var in AdminUpdateWarrantyStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	updated, err := h.svc.AdminUpdateWarrantyStatus(r.Context(), id, actor, in.Status, r.RemoteAddr)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_STATUS", err.Error())
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"warranty": updated})
}

// AdminDeleteWarranty permanently deletes a warranty sticker.
func (h *Handler) AdminDeleteWarranty(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid warranty ID")
		return
	}
	if err := h.svc.AdminDeleteWarranty(r.Context(), id, actor, r.RemoteAddr); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not delete warranty")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// AdminListClaims returns all RMA tickets for admin operations.
func (h *Handler) AdminListClaims(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !(strings.EqualFold(actor.Role, "ADMIN") || shopScope(r.Context()) != nil) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	q := r.URL.Query()
	list, err := h.svc.ListAllClaims(r.Context(), q.Get("status"), q.Get("search"))
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load warranty claims")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"claims": list})
}

// AdminUpdateClaimStatus transitions an RMA ticket along the State Machine.
func (h *Handler) AdminUpdateClaimStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !(strings.EqualFold(actor.Role, "ADMIN") || shopScope(r.Context()) != nil) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid claim ID")
		return
	}
	var in AdminUpdateClaimStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	claim, err := h.svc.AdminTransitionClaimStatus(r.Context(), id, actor, in, r.RemoteAddr)
	if err != nil {
		writeClaimError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"claim": claim})
}

func writeClaimError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrWarrantyNotFound), errors.Is(err, ErrClaimNotFound):
		httpx.Error(w, http.StatusNotFound, "ERR_NOT_FOUND", err.Error())
	case errors.Is(err, ErrForbidden):
		httpx.Error(w, http.StatusForbidden, "ERR_FORBIDDEN", err.Error())
	case errors.Is(err, ErrClaimAlreadyOpen):
		httpx.Error(w, http.StatusConflict, "ERR_RMA_ALREADY_OPEN", err.Error())
	case errors.Is(err, ErrWarrantyNotActive), errors.Is(err, ErrInvalidTransition), errors.Is(err, ErrInvalidClaimInput):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_RMA_REQUEST", err.Error())
	default:
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to process RMA request")
	}
}

// ResubmitClaim lets a user edit and resubmit a previously rejected RMA claim.
func (h *Handler) ResubmitClaim(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	rmaCode := chi.URLParam(r, "rmaCode")
	var in ResubmitClaimInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	claim, err := h.svc.ResubmitClaim(r.Context(), rmaCode, actor, in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "RESUBMIT_FAILED", err.Error())
		return
	}
	h.svc.audit.Record(r, "RMA_CLAIM_RESUBMITTED", "WARRANTY_CLAIM", rmaCode)
	httpx.JSON(w, http.StatusOK, map[string]any{"claim": claim})
}

// GetClaimHistory returns the state transition log for an RMA claim.
func (h *Handler) GetClaimHistory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.ID == uuid.Nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	rmaCode := chi.URLParam(r, "rmaCode")
	claim, err := h.svc.GetClaimByRMACode(r.Context(), rmaCode)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "Claim not found")
		return
	}
	if !strings.EqualFold(actor.Role, "ADMIN") && (claim.UserID == nil || *claim.UserID != actor.ID) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Access denied")
		return
	}
	history, err := h.svc.GetClaimHistory(r.Context(), claim.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load history")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"history": history})
}

// AdminGetClaimHistory returns the state transition log for an RMA claim (admin view).
func (h *Handler) AdminGetClaimHistory(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !(strings.EqualFold(actor.Role, "ADMIN") || shopScope(r.Context()) != nil) {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid claim ID")
		return
	}
	history, err := h.svc.GetClaimHistory(r.Context(), id)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load history")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"history": history})
}

// RegisterSellerRoutes mounts the claim screens for a shop, limited to its own orders.
func (h *Handler) RegisterSellerRoutes(r chi.Router) {
	r.Get("/warranties", h.AdminListWarranties)
	r.Get("/warranties/claims", h.AdminListClaims)
	r.With(h.ownClaim).Get("/warranties/claims/{id}/history", h.AdminGetClaimHistory)
	r.With(h.ownClaim).Patch("/warranties/claims/{id}/status", h.AdminUpdateClaimStatus)
}

func (h *Handler) ownClaim(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id, err := uuid.Parse(chi.URLParam(r, "id"))
		shop := shopScope(r.Context())
		if err != nil || shop == nil || !h.svc.ShopOwnsClaim(r.Context(), id, *shop) {
			httpx.Error(w, http.StatusNotFound, "ERR_NOT_FOUND", "Claim not found")
			return
		}
		next.ServeHTTP(w, r)
	})
}
