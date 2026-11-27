package order

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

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
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Post("/orders", h.CreateOrder)
	r.Get("/orders/{code}", h.GetOrderByCode)

	// Authenticated customer endpoints
	r.Group(func(cr chi.Router) {
		cr.Use(authMiddleware)
		cr.Get("/orders/my", h.ListUserOrders)
	})
}

// RegisterAdminRoutes wires operational order fulfillment endpoints with RBAC protection.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(ar chi.Router) {
		ar.Use(authMiddleware)
		ar.Get("/overview", h.AdminGetOverview)
		ar.Get("/orders", h.AdminListOrders)
		ar.Get("/orders/{code}", h.AdminGetOrder)
		ar.Put("/orders/{code}/status", h.AdminUpdateOrderStatus)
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
		if errors.Is(err, ErrEmptyCustomerInfo) || errors.Is(err, ErrEmptyItems) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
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

	httpx.JSON(w, http.StatusOK, map[string]any{"order": order})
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
		if d, err := strconv.Atoi(dStr); err == nil && d > 0 && d <= 90 {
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

	if err := h.svc.UpdateOrderStatus(r.Context(), code, input.Status); err != nil {
		if errors.Is(err, ErrInvalidStatus) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_STATUS", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update status")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"status": "updated", "orderCode": code, "newStatus": input.Status})
	if h.svc.audit != nil {
		h.svc.audit.Log(audit.CreateLogInput{
			ActorID:     &actor.ID,
			ActorEmail:  actor.Email,
			ActorRole:   actor.Role,
			Action:      "ORDER_STATUS_UPDATE",
			EntityType:  "ORDER",
			EntityID:    code,
			Description: "Updated order " + code + " status to " + input.Status,
			Metadata:    map[string]any{"newStatus": input.Status},
			IPAddress:   r.RemoteAddr,
			Status:      "SUCCESS",
		})
	}
}
