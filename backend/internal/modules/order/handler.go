package order

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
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

// Handler processes HTTP traffic for customer checkout and admin order fulfillment.
type Handler struct {
	svc *Service
}

// NewHandler initializes order HTTP handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes wires public and customer order endpoints into router.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, optionalAuth ...func(http.Handler) http.Handler) {
	orderLimiter := httpx.RateLimit(20, time.Minute)
	lookupLimiter := httpx.RateLimit(30, time.Minute)
	if len(optionalAuth) > 0 && optionalAuth[0] != nil {
		r.With(lookupLimiter, optionalAuth[0]).Get("/orders/{code}", h.GetOrderByCode)
	} else {
		r.With(lookupLimiter).Get("/orders/{code}", h.GetOrderByCode)
	}
	r.With(httpx.RateLimit(30, time.Minute)).Post("/orders/validate-coupon", h.ValidateCoupon)
	r.Get("/coupons", h.GetActiveCoupons)

	// Authenticated customer endpoints
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/orders/my", h.ListUserOrders)
		cr.With(orderLimiter).Post("/orders", h.CreateOrder)
		cr.With(orderLimiter).Post("/orders/{code}/transferred", h.ReportTransfer)
		cr.With(orderLimiter).Post("/orders/{code}/cancel", h.CancelMyOrder)
	})
}

// RegisterAdminRoutes wires operational order fulfillment endpoints with RBAC protection.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(ar chi.Router) {
		ar.Use(authMiddleware)
		ar.Get("/overview", h.AdminGetOverview)
		ar.Get("/orders", h.AdminListOrders)
		ar.Post("/orders", h.AdminCreateOrder)
		ar.Get("/orders/{code}", h.AdminGetOrder)
		ar.Put("/orders/{code}", h.AdminUpdateOrder)
		ar.Put("/orders/{code}/status", h.AdminUpdateOrderStatus)
		ar.Delete("/orders/{code}", h.AdminDeleteOrder)
		ar.Get("/coupons", h.AdminListCoupons)
		ar.Post("/coupons", h.AdminCreateCoupon)
		ar.Put("/coupons/{id}", h.AdminUpdateCoupon)
		ar.Delete("/coupons/{id}", h.AdminDeleteCoupon)
	})
}

// CreateOrder receives customer checkout submission and commits to database.
func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	var input CreateOrderInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}

	var userID *uuid.UUID
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		userID = &actor.ID
	}

	order, err := h.svc.CreateOrder(r.Context(), input, userID)
	if err != nil {
		if errors.Is(err, ErrEmptyCustomerInfo) || errors.Is(err, ErrEmptyItems) || errors.Is(err, ErrInvalidOrder) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrOutOfStock) {
			httpx.Error(w, http.StatusConflict, "ERR_OUT_OF_STOCK", err.Error())
			return
		}
		if errors.Is(err, ErrInvalidCoupon) {
			httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_COUPON", err.Error())
			return
		}
		if errors.Is(err, ErrCreditLimitExceeded) {
			httpx.Error(w, http.StatusConflict, "ERR_CREDIT_LIMIT_EXCEEDED", err.Error())
			return
		}
		if errors.Is(err, ErrGarageNotEligible) {
			httpx.Error(w, http.StatusForbidden, "ERR_GARAGE_NOT_ELIGIBLE", err.Error())
			return
		}
		if r.Context().Err() == nil {
			slog.Error("create order failed", "error", err)
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not create order")
		return
	}

	httpx.JSON(w, http.StatusCreated, map[string]any{"order": order})
	if h.svc.audit != nil {
		role := "GUEST"
		email := input.Phone
		if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
			role = actor.Role
			email = actor.Email
		}
		h.svc.audit.Log(audit.CreateLogInput{
			ActorID:     userID,
			ActorEmail:  email,
			ActorRole:   role,
			Action:      "ORDER_CREATE",
			EntityType:  "ORDER",
			EntityID:    order.OrderCode,
			Description: "Created order " + order.OrderCode + " for " + order.CustomerName,
			Metadata:    map[string]any{"totalAmount": order.TotalAmount, "paymentMethod": order.PaymentMethod, "itemsCount": len(order.Items)},
			IPAddress:   r.RemoteAddr,
			Status:      "SUCCESS",
		})
	}
}

// ListUserOrders returns order history for logged-in user or garage member.
func (h *Handler) ListUserOrders(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}

	orders, err := h.svc.ListUserOrders(r.Context(), actor.ID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not fetch orders")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"orders": orders})
}

// GetOrderByCode fetches order for customer tracker view.
func (h *Handler) GetOrderByCode(w http.ResponseWriter, r *http.Request) {
	code := chi.URLParam(r, "code")
	if code == "" {
		httpx.Error(w, http.StatusBadRequest, "INVALID_CODE", "Order code is required")
		return
	}

	order, err := h.svc.GetOrderByCode(r.Context(), code)
	if err != nil {
		if errors.Is(err, ErrOrderNotFound) {
			httpx.Error(w, http.StatusNotFound, "ORDER_NOT_FOUND", "Order does not exist")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve order")
		return
	}

	// Anyone but the buyer or an admin sees progress only.
	actor, actorErr := authz.GetActor(r.Context())
	isOwner := actorErr == nil && actor.ID != uuid.Nil && order.UserID != nil && *order.UserID == actor.ID
	isAdmin := actorErr == nil && strings.EqualFold(actor.Role, "ADMIN")
	if !isOwner && !isAdmin {
		items := make([]map[string]any, 0, len(order.Items))
		for _, it := range order.Items {
			items = append(items, map[string]any{"name": it.ProductName, "quantity": it.Quantity})
		}
		httpx.JSON(w, http.StatusOK, map[string]any{"order": map[string]any{
			"orderCode": order.OrderCode, "status": order.Status, "createdAt": order.CreatedAt, "items": items,
		}})
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"order": order})
}

// ReportTransfer records that the buyer says the bank transfer was sent.
func (h *Handler) ReportTransfer(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	if err := h.svc.ReportTransfer(r.Context(), chi.URLParam(r, "code"), actor.ID); err != nil {
		writeTransitionError(w, err)
		return
	}
	h.svc.audit.Record(r, "ORDER_TRANSFER_REPORTED", "ORDER", chi.URLParam(r, "code"))
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// CancelMyOrder lets the buyer cancel an order that is still unpaid.
func (h *Handler) CancelMyOrder(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	code := chi.URLParam(r, "code")
	if err := h.svc.Transition(r.Context(), Transition{Code: code, Status: "DA_HUY", Actor: "USER", Note: "CANCELLED_BY_BUYER", BuyerID: &actor.ID}); err != nil {
		writeTransitionError(w, err)
		return
	}
	h.svc.audit.Record(r, "ORDER_CANCEL", "ORDER", code)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func writeTransitionError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrInvalidStatus):
		httpx.Error(w, http.StatusBadRequest, "INVALID_STATUS", err.Error())
	case errors.Is(err, ErrInvalidTransition):
		httpx.Error(w, http.StatusConflict, "INVALID_TRANSITION", err.Error())
	case errors.Is(err, ErrOrderNotFound):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
	default:
		slog.Error("order status change failed", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update status")
	}
}

func (h *Handler) orderBuyer(ctx context.Context, code string) *uuid.UUID {
	o, err := h.svc.GetOrderByCode(ctx, code)
	if err != nil {
		slog.Warn("audit order buyer", "code", code, "error", err)
		return nil
	}
	return o.UserID
}

// logAdmin records an admin change to an order or coupon.
func (h *Handler) logAdmin(r *http.Request, action, entity, id string, metadata map[string]any, buyer ...*uuid.UUID) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || h.svc.audit == nil {
		return
	}
	var subject *uuid.UUID
	if len(buyer) > 0 {
		subject = buyer[0]
	} else if entity == "ORDER" {
		subject = h.orderBuyer(r.Context(), id)
	}
	h.svc.audit.Log(audit.CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
		Action: action, EntityType: entity, EntityID: id, Description: action + " " + id,
		Metadata: metadata, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		SubjectUserID: subject,
	})
}

// AdminGetOverview returns summary counters and recent orders for dashboard.
func (h *Handler) AdminGetOverview(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}

	days := 7
	if dStr := r.URL.Query().Get("days"); dStr != "" {
		if d, err := strconv.Atoi(dStr); err == nil && d > 0 && d <= 365 {
			days = d
		}
	}

	overview, err := h.svc.GetAdminOverview(r.Context(), days)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not fetch admin overview")
		return
	}

	httpx.JSON(w, http.StatusOK, overview)
}

// AdminListOrders fetches all orders for administrative dashboard.
func (h *Handler) AdminListOrders(w http.ResponseWriter, r *http.Request) {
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

	res, err := h.svc.ListAdminOrdersPaginated(r.Context(), status, search, page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not fetch orders")
		return
	}

	httpx.JSON(w, http.StatusOK, res)
}

// AdminGetOrder retrieves full order details for printable packing slip.
func (h *Handler) AdminGetOrder(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}

	code := chi.URLParam(r, "code")
	order, err := h.svc.GetOrderByCode(r.Context(), code)
	if err != nil {
		if errors.Is(err, ErrOrderNotFound) {
			httpx.Error(w, http.StatusNotFound, "ORDER_NOT_FOUND", "Order does not exist")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to retrieve order")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"order": order})
}

// AdminUpdateOrderStatus transitions order state during fulfillment.
func (h *Handler) AdminUpdateOrderStatus(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Administrative privileges required")
		return
	}

	code := chi.URLParam(r, "code")
	var input UpdateOrderStatusInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}

	if err := h.svc.Transition(r.Context(), Transition{Code: code, Status: input.Status, Actor: "ADMIN", Note: strings.TrimSpace(input.Reason)}); err != nil {
		writeTransitionError(w, err)
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"status": "updated", "orderCode": code, "newStatus": input.Status})
	if h.svc.audit != nil {
		h.svc.audit.Log(audit.CreateLogInput{
			ActorID:       &actor.ID,
			ActorEmail:    actor.Email,
			ActorRole:     actor.Role,
			Action:        "ORDER_STATUS_UPDATE",
			EntityType:    "ORDER",
			EntityID:      code,
			Description:   "Updated order " + code + " status to " + input.Status,
			Metadata:      map[string]any{"newStatus": input.Status, "reason": input.Reason},
			SubjectUserID: h.orderBuyer(r.Context(), code),
			IPAddress:     r.RemoteAddr,
			Status:        "SUCCESS",
		})
	}
}

// GetActiveCoupons returns currently active promotional coupons for storefront checkout.
func (h *Handler) GetActiveCoupons(w http.ResponseWriter, r *http.Request) {
	coupons, err := h.svc.ListCoupons(r.Context(), true)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to list coupons")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"coupons": coupons})
}

// ValidateCoupon checks coupon eligibility and returns discount amount for a subtotal.
func (h *Handler) ValidateCoupon(w http.ResponseWriter, r *http.Request) {
	var input ValidateCouponInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10)).Decode(&input); err != nil || len(input.Items) > 100 {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	res, err := h.svc.ValidateCoupon(r.Context(), input)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to validate coupon")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminCreateOrder creates a manual order on behalf of a phone/Zalo/garage customer.
func (h *Handler) AdminCreateOrder(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can create manual orders")
		return
	}
	var input CreateOrderInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	o, err := h.svc.CreateOrder(r.Context(), input, nil)
	if err != nil {
		if errors.Is(err, ErrEmptyCustomerInfo) || errors.Is(err, ErrEmptyItems) || errors.Is(err, ErrInvalidOrder) || errors.Is(err, ErrInvalidCoupon) || errors.Is(err, ErrGarageNotEligible) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrOutOfStock) || errors.Is(err, ErrCreditLimitExceeded) {
			httpx.Error(w, http.StatusConflict, "ORDER_CONFLICT", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", err.Error())
		return
	}
	h.logAdmin(r, "ORDER_CREATE_MANUAL", "ORDER", o.OrderCode, map[string]any{"totalAmount": o.TotalAmount})
	httpx.JSON(w, http.StatusCreated, map[string]any{"order": o})
}

// AdminUpdateOrder updates customer and shipping fields on an existing order.
func (h *Handler) AdminUpdateOrder(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can update orders")
		return
	}
	code := chi.URLParam(r, "code")
	var in UpdateOrderInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	o, err := h.svc.UpdateOrderDetails(r.Context(), code, in)
	if err != nil {
		if errors.Is(err, ErrEmptyCustomerInfo) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrOrderNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update order")
		return
	}
	h.logAdmin(r, "ORDER_DETAILS_UPDATE", "ORDER", code, nil)
	httpx.JSON(w, http.StatusOK, map[string]any{"order": o})
}

// AdminDeleteOrder deletes a cancelled order (status must be DA_HUY).
func (h *Handler) AdminDeleteOrder(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can delete orders")
		return
	}
	code := chi.URLParam(r, "code")
	buyer := h.orderBuyer(r.Context(), code)
	if err := h.svc.DeleteCancelledOrder(r.Context(), code); err != nil {
		if errors.Is(err, ErrOrderNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
			return
		}
		if errors.Is(err, ErrOrderNotCancelled) {
			httpx.Error(w, http.StatusConflict, "ERR_ORDER_NOT_CANCELLED", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not delete order")
		return
	}
	h.logAdmin(r, "ORDER_DELETE", "ORDER", code, nil, buyer)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListCoupons returns all coupons for administrator management.
func (h *Handler) AdminListCoupons(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can manage coupons")
		return
	}
	coupons, err := h.svc.ListCoupons(r.Context(), false)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to list coupons")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"coupons": coupons})
}

// AdminCreateCoupon creates a new promotional coupon code.
func (h *Handler) AdminCreateCoupon(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can create coupons")
		return
	}
	var in UpsertCouponInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	coupon, err := h.svc.CreateCoupon(r.Context(), in)
	if err != nil {
		writeCouponError(w, err, "Failed to create coupon")
		return
	}
	h.logAdmin(r, "COUPON_CREATE", "COUPON", coupon.Code, map[string]any{"type": coupon.DiscountType, "value": coupon.DiscountValue})
	httpx.JSON(w, http.StatusCreated, map[string]any{"coupon": coupon})
}

// AdminUpdateCoupon updates an existing promotional coupon code.
func (h *Handler) AdminUpdateCoupon(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can update coupons")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid coupon UUID")
		return
	}
	var in UpsertCouponInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	coupon, err := h.svc.UpdateCoupon(r.Context(), id, in)
	if err != nil {
		writeCouponError(w, err, "Failed to update coupon")
		return
	}
	h.logAdmin(r, "COUPON_UPDATE", "COUPON", coupon.Code, map[string]any{"type": coupon.DiscountType, "value": coupon.DiscountValue, "active": coupon.IsActive})
	httpx.JSON(w, http.StatusOK, map[string]any{"coupon": coupon})
}

// AdminDeleteCoupon deletes a coupon code by UUID.
func (h *Handler) AdminDeleteCoupon(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || actor.Role != "ADMIN" {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only administrators can delete coupons")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid coupon UUID")
		return
	}
	if err := h.svc.DeleteCoupon(r.Context(), id); err != nil {
		writeCouponError(w, err, "Failed to delete coupon")
		return
	}
	h.logAdmin(r, "COUPON_DELETE", "COUPON", id.String(), nil)
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func writeCouponError(w http.ResponseWriter, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidCouponInput):
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
	case errors.Is(err, ErrDuplicateCoupon):
		httpx.Error(w, http.StatusConflict, "DUPLICATE_COUPON", err.Error())
	case errors.Is(err, ErrCouponNotFound):
		httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
	default:
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", fallback)
	}
}
