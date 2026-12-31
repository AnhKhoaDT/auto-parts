package seller

import (
	"encoding/json"
	"errors"
	"net/http"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"
	"time"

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
		sr.With(httpx.RateLimit(10, time.Minute)).Post("/register", h.Register)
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
		admin.Get("/sellers/fee-settings", h.GetFeeSettings)
		admin.Get("/sellers/fee-statements", h.listStatements)
		admin.Post("/sellers/fee-statements/generate", h.generateStatements)
		admin.Patch("/sellers/fee-statements/{id}/paid", h.markStatementPaid)
		admin.Put("/sellers/fee-settings", h.UpdateFeeSettings)
		admin.Get("/sellers/{id}", h.GetSellerDetail)
		admin.Put("/sellers/{id}", h.AdminUpdateSeller)
		admin.Delete("/sellers/{id}", h.DeleteSeller)
		admin.Patch("/sellers/{id}/status", h.UpdateStatus)
		admin.Patch("/sellers/{id}/commission", h.UpdateCommission)
	})
}

// RegisterSellerPortalRoutes registers seller-scoped product and order endpoints.
func (h *Handler) RegisterSellerPortalRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, uploadHandler http.HandlerFunc) {
	r.Route("/seller", func(sr chi.Router) {
		sr.Use(authMiddleware)
		sr.Get("/me", h.GetMe)
		sr.Group(func(shop chi.Router) {
			shop.Use(authz.RequireApprovedSeller(h.service.LookupApprovedSellerID))
			shop.With(httpx.RateLimit(10, time.Minute)).Put("/profile", h.UpdateProfile)
			shop.Get("/products", h.ListProducts)
			shop.With(httpx.RateLimit(30, time.Minute)).Post("/products", h.CreateProduct)
			shop.Put("/products/{id}", h.UpdateProduct)
			shop.Delete("/products/{id}", h.DeleteProduct)
			shop.Get("/orders", h.ListOrders)
			shop.Get("/orders/summary", h.OrderSummary)
			shop.Get("/orders/{code}", h.GetOrder)
			shop.Patch("/orders/{code}/status", h.UpdateOrderStatus)
			shop.Get("/fee-statements", h.listOwnStatements)
			shop.Get("/coupons", h.ListCoupons)
			shop.Post("/coupons", h.CreateCoupon)
			shop.Put("/coupons/{id}", h.UpdateCoupon)
			shop.Delete("/coupons/{id}", h.DeleteCoupon)
			if uploadHandler != nil {
				shop.Post("/upload", uploadHandler)
			}
		})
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

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var in RegisterSellerInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	s, err := h.service.Register(r.Context(), in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusCreated, s)
}

func (h *Handler) Apply(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in struct {
		ApplySellerInput
		AcceptTerms bool `json:"accept_terms"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	if !in.AcceptTerms {
		writeError(w, ErrConsentRequired)
		return
	}
	s, err := h.service.Apply(r.Context(), actor.ID, in.ApplySellerInput)
	if err != nil {
		writeError(w, err)
		return
	}
	h.service.consent(r.Context(), &actor.ID)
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
	updated, err := h.service.UpdateStatus(r.Context(), actor.ID, actor.Email, sellerID, in.Status, in.Reason)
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
	h.service.audit.Record(r, "PRODUCT_CREATE", "PRODUCT", p.ID.String())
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
	h.service.audit.Record(r, "PRODUCT_UPDATE", "PRODUCT", prodID.String())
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
	h.service.audit.Record(r, "PRODUCT_DELETE", "PRODUCT", prodID.String())
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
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

func (h *Handler) GetFeeSettings(w http.ResponseWriter, r *http.Request) {
	fs, err := h.service.GetFeeSettings(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, fs)
}

func (h *Handler) UpdateFeeSettings(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in UpdateFeeSettingsInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	fs, err := h.service.UpdateFeeSettings(r.Context(), actor.ID, actor.Email, in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, fs)
}

func (h *Handler) GetSellerDetail(w http.ResponseWriter, r *http.Request) {
	sellerID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid seller id")
		return
	}
	d, err := h.service.GetSellerDetail(r.Context(), sellerID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, d)
}

func (h *Handler) AdminUpdateSeller(w http.ResponseWriter, r *http.Request) {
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
	var in AdminUpdateSellerInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	d, err := h.service.AdminUpdateSeller(r.Context(), actor.ID, actor.Email, sellerID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, d)
}

func (h *Handler) DeleteSeller(w http.ResponseWriter, r *http.Request) {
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
	if err := h.service.DeleteSeller(r.Context(), actor.ID, actor.Email, sellerID); err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (h *Handler) UpdateCommission(w http.ResponseWriter, r *http.Request) {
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
	var in struct {
		CommissionRate float64 `json:"commission_rate"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	updated, err := h.service.UpdateCommissionRate(r.Context(), actor.ID, actor.Email, sellerID, in.CommissionRate)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, updated)
}

func (h *Handler) ListCoupons(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	items, err := h.service.ListCoupons(r.Context(), sellerID)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) CreateCoupon(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	var in UpsertSellerCouponInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	c, err := h.service.CreateCoupon(r.Context(), sellerID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "COUPON_CREATE", "COUPON", c.Code)
	httpx.JSON(w, http.StatusCreated, c)
}

func (h *Handler) UpdateCoupon(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	couponID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid coupon id")
		return
	}
	var in UpsertSellerCouponInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_BODY", "Invalid JSON payload")
		return
	}
	c, err := h.service.UpdateCoupon(r.Context(), sellerID, couponID, in)
	if err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "COUPON_UPDATE", "COUPON", c.Code)
	httpx.JSON(w, http.StatusOK, c)
}

func (h *Handler) DeleteCoupon(w http.ResponseWriter, r *http.Request) {
	sellerID, err := authz.GetSellerID(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller required")
		return
	}
	couponID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_ID", "Invalid coupon id")
		return
	}
	if err := h.service.DeleteCoupon(r.Context(), sellerID, couponID); err != nil {
		writeError(w, err)
		return
	}
	h.service.audit.Record(r, "COUPON_DELETE", "COUPON", couponID.String())
	httpx.JSON(w, http.StatusOK, map[string]bool{"deleted": true})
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
	o, err := h.service.UpdateOrderStatus(r.Context(), sellerID, chi.URLParam(r, "code"), in.Status, in.Reason)
	if err != nil {
		writeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, o)
}

func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrUnverified):
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_UNVERIFIED", err.Error())
	case errors.Is(err, ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_INPUT", err.Error())
	case errors.Is(err, ErrDuplicateCoupon):
		httpx.Error(w, http.StatusConflict, "DUPLICATE_COUPON", err.Error())
	case errors.Is(err, ErrConsentRequired):
		httpx.Error(w, http.StatusBadRequest, "ERR_CONSENT_REQUIRED", err.Error())
	case errors.Is(err, ErrEmailExists):
		httpx.Error(w, http.StatusConflict, "ERR_EMAIL_EXISTS", err.Error())
	case errors.Is(err, ErrAlreadyApplied):
		httpx.Error(w, http.StatusConflict, "ERR_SELLER_ALREADY_APPLIED", err.Error())
	case errors.Is(err, ErrNotFound):
		httpx.Error(w, http.StatusNotFound, "ERR_NOT_FOUND", err.Error())
	case errors.Is(err, ErrWrongPassword):
		httpx.Error(w, http.StatusForbidden, "ERR_PASSWORD_REQUIRED", err.Error())
	case errors.Is(err, ErrForbidden):
		httpx.Error(w, http.StatusForbidden, "ERR_FORBIDDEN", err.Error())
	case errors.Is(err, ErrCannotDeletePlatform), errors.Is(err, ErrSellerHasOrders), errors.Is(err, ErrSellerHasProducts):
		httpx.Error(w, http.StatusConflict, "ERR_SELLER_DELETE_CONFLICT", err.Error())
	case errors.Is(err, ErrInvalidStatus):
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_STATUS_TRANSITION", err.Error())
	default:
		httpx.Error(w, http.StatusInternalServerError, "ERR_INTERNAL", "Internal server error")
	}
}
