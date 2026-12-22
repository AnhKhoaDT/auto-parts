package seller

import (
	"encoding/json"
	"errors"
	"net/http"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes public, admin, and seller-scoped HTTP endpoints.
type Handler struct {
	service *Service
}

// NewHandler creates a seller Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{service: svc}
}

// RegisterPublicRoutes registers public shop lookup and seller onboarding endpoints.
func (h *Handler) RegisterPublicRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Route("/sellers", func(sr chi.Router) {
		sr.Get("/{slug}", h.GetPublicShop)
		sr.Group(func(authed chi.Router) {
			authed.Use(authMiddleware)
			authed.Post("/apply", h.Apply)
			authed.Get("/me", h.GetMe)
		})
	})
}

// RegisterAdminRoutes registers admin seller approval routes.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware, authz.RequireRole("ADMIN"))
		admin.Get("/sellers", h.ListAdmin)
		admin.Patch("/sellers/{id}/status", h.UpdateStatus)
	})
}

// RegisterSellerPortalRoutes registers seller-scoped product and order endpoints.
func (h *Handler) RegisterSellerPortalRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, uploadHandler http.HandlerFunc) {
	r.Route("/seller", func(sr chi.Router) {
		sr.Use(authMiddleware, authz.RequireRole("SELLER", "ADMIN"), authz.RequireApprovedSeller(h.service.LookupApprovedSellerID))
		sr.Get("/products", h.ListProducts)
		sr.Post("/products", h.CreateProduct)
		sr.Put("/products/{id}", h.UpdateProduct)
		sr.Delete("/products/{id}", h.DeleteProduct)
		sr.Get("/orders", h.ListOrders)
		sr.Get("/orders/{code}", h.GetOrder)
		sr.Patch("/orders/{code}/status", h.UpdateOrderStatus)
		if uploadHandler != nil {
			sr.Post("/upload", uploadHandler)
		}
	})
}

func (h *Handler) GetPublicShop(w http.ResponseWriter, r *http.Request) {
	resp, err := h.service.GetPublicBySlug(r.Context(), chi.URLParam(r, "slug"))
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, resp)
}

func (h *Handler) Apply(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in ApplySellerInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	s, err := h.service.Apply(r.Context(), actor.ID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, s)
}

func (h *Handler) GetMe(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	s, err := h.service.GetByUserID(r.Context(), actor.ID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, s)
}

func (h *Handler) ListAdmin(w http.ResponseWriter, r *http.Request) {
	items, err := h.service.ListAdmin(r.Context(), r.URL.Query().Get("status"))
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) UpdateStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	sellerID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid seller id")
		return
	}
	var in UpdateStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	updated, err := h.service.UpdateStatus(r.Context(), actor.ID, actor.Email, sellerID, in.Status)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, updated)
}

func (h *Handler) ListProducts(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	items, err := h.service.ListProducts(r.Context(), sellerID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) CreateProduct(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	var in UpsertSellerProductInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	p, err := h.service.CreateProduct(r.Context(), sellerID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, p)
}

func (h *Handler) UpdateProduct(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	prodID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid product id")
		return
	}
	var in UpsertSellerProductInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	p, err := h.service.UpdateProduct(r.Context(), sellerID, prodID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, p)
}

func (h *Handler) DeleteProduct(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	prodID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid product id")
		return
	}
	if err := h.service.DeleteProduct(r.Context(), sellerID, prodID); err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	items, err := h.service.ListOrders(r.Context(), sellerID, r.URL.Query().Get("status"))
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	o, err := h.service.GetOrderByCode(r.Context(), sellerID, chi.URLParam(r, "code"))
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, o)
}

func (h *Handler) UpdateOrderStatus(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	var in UpdateStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	o, err := h.service.UpdateOrderStatus(r.Context(), sellerID, chi.URLParam(r, "code"), in.Status)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, o)
}

func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_INPUT", err.Error())
	case errors.Is(err, ErrAlreadyApplied):
		httpx.Error(w, http.StatusConflict, "ERR_SELLER_ALREADY_APPLIED", err.Error())
	case errors.Is(err, ErrNotFound):
		httpx.Error(w, http.StatusNotFound, "ERR_NOT_FOUND", err.Error())
	case errors.Is(err, ErrForbidden):
		httpx.Error(w, http.StatusForbidden, "ERR_FORBIDDEN", err.Error())
	case errors.Is(err, ErrInvalidStatus):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_STATUS_TRANSITION", err.Error())
	default:
		httpx.Error(w, http.StatusInternalServerError, "ERR_INTERNAL", "Internal server error")
	}
}
