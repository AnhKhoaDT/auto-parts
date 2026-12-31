package identity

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
	"autoparts-backend/internal/platform/mailer"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// Handler exposes HTTP controllers for authentication and session management.
type Handler struct {
	svc         *Service
	environment string
	audit       *audit.Service
	mailer      *mailer.SMTPMailer

	shopStatus ShopStatusFunc
}

// SetMailer configures optional SMTP delivery for password reset OTPs.
func (h *Handler) SetMailer(m *mailer.SMTPMailer) {
	h.mailer = m
}

// ShopStatusFunc returns the approval status of the account's shop, empty when it has none.
type ShopStatusFunc func(ctx context.Context, userID uuid.UUID) (string, error)

// SetShopStatus wires the shop check that guards the Seller Center.
func (h *Handler) SetShopStatus(status ShopStatusFunc) {
	h.shopStatus = status
}

// NewHandler constructs a Handler instance with environment awareness for cookie flags.
func NewHandler(svc *Service, env string, auditSvc ...*audit.Service) *Handler {
	var a *audit.Service
	if len(auditSvc) > 0 {
		a = auditSvc[0]
	}
	return &Handler{svc: svc, environment: env, audit: a}
}

// RegisterRoutes binds authentication endpoints to the chi sub-router.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	authLimiter := httpx.RateLimit(15, time.Minute)
	r.With(authLimiter).Post("/register", h.Register)
	r.With(authLimiter).Post("/verify-email", h.VerifyEmail)
	r.With(httpx.RateLimit(3, time.Minute)).Post("/resend-verification", h.ResendVerification)
	r.With(authLimiter).Post("/login", h.Login)
	r.With(authLimiter).Post("/forgot-password", h.ForgotPassword)
	r.With(authLimiter).Post("/reset-password", h.ResetPassword)
	r.Post("/refresh", h.Refresh)
	r.Post("/logout", h.Logout)

	r.Group(func(protected chi.Router) {
		protected.Use(authMiddleware)
		protected.Get("/me", h.Me)
		protected.Patch("/me", h.UpdateMe)
		protected.With(authLimiter).Delete("/me", h.DeleteMe)
		protected.With(authLimiter).Post("/change-password", h.ChangePassword)
		h.phoneRoutes(protected)
	})
}

// RegisterAdminRoutes binds administration endpoints requiring elevated privileges.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	adminLimiter := httpx.RateLimit(15, time.Minute)
	r.With(adminLimiter).Post("/login", h.AdminLogin)
	r.Post("/logout", h.AdminLogout)
	r.Post("/refresh", h.AdminRefresh)

	r.Group(func(protected chi.Router) {
		protected.Use(authMiddleware)
		protected.Get("/me", h.Me)
	})
}

// RegisterAdminUserRoutes mounts user account management endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminUserRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware)
		admin.Get("/users", h.AdminListUsers)
		admin.Post("/users", h.AdminCreateUser)
		admin.Patch("/users/{id}", h.AdminUpdateUser)
		admin.Post("/users/{id}/reset-password", h.AdminResetPassword)
		admin.Patch("/users/{id}/activation", h.AdminSetActivation)
		admin.Get("/users/otps", h.AdminListResetOTPs)
		admin.Post("/users/otps/resend", h.AdminResendResetOTP)
		admin.Post("/users/otps/support", h.AdminIssueSupportOTP)
	})
}

// AdminListUsers returns paginated user accounts for admin management.
func (h *Handler) AdminListUsers(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.svc.ListUsers(r.Context(), q.Get("role"), q.Get("status"), q.Get("activation"), q.Get("search"), page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load users")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminCreateUser creates a new user account with specified role.
func (h *Handler) AdminCreateUser(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	var in AdminCreateUserInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	user, err := h.svc.AdminCreateUser(r.Context(), in)
	if err != nil {
		if errors.Is(err, ErrDuplicateEmail) {
			httpx.Error(w, http.StatusConflict, "EMAIL_EXISTS", "Email already exists")
			return
		}
		if errors.Is(err, ErrInvalidInput) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrWeakPassword) {
			httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
			return
		}
		httpx.Error(w, http.StatusBadRequest, "CREATE_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "USER_CREATE", EntityType: "USER", EntityID: user.ID.String(),
			Description: "Created user " + user.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"user": user})
}

// AdminUpdateUser updates profile fields, role, or active lock status.
func (h *Handler) AdminUpdateUser(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	targetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid user UUID")
		return
	}
	var in AdminUpdateUserInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	updated, err := h.svc.AdminUpdateUser(r.Context(), actor.ID, targetID, in)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "User not found")
			return
		}
		if errors.Is(err, ErrInvalidInput) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrWeakPassword) {
			httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
			return
		}
		httpx.Error(w, http.StatusBadRequest, "UPDATE_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "USER_UPDATE", EntityType: "USER", EntityID: updated.ID.String(), SubjectUserID: &updated.ID,
			Description: "Updated user " + updated.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"user": updated})
}

// AdminSetActivation activates or revokes an account by hand.
func (h *Handler) AdminSetActivation(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	targetID, err := uuid.Parse(chi.URLParam(r, "id"))
	var in struct {
		Activated *bool `json:"activated"`
	}
	if err != nil || json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&in) != nil || in.Activated == nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid request")
		return
	}
	if err := h.svc.SetActivation(r.Context(), targetID, *in.Activated); err != nil {
		if errors.Is(err, ErrUserNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "User not found")
			return
		}
		slog.Error("set activation", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not update activation")
		return
	}
	action := "USER_DEACTIVATE"
	if *in.Activated {
		action = "USER_ACTIVATE"
	}
	h.audit.Log(audit.CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
		Action: action, EntityType: "USER", EntityID: targetID.String(), SubjectUserID: &targetID,
		Description: action + " " + targetID.String(), IPAddress: r.RemoteAddr,
	})
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// AdminResetPassword sets a new password for a user account.
func (h *Handler) AdminResetPassword(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	targetID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid user UUID")
		return
	}
	var in AdminResetPasswordInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	if err := h.svc.AdminResetPassword(r.Context(), targetID, in.NewPassword); err != nil {
		if errors.Is(err, ErrUserNotFound) {
			httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "User not found")
			return
		}
		if errors.Is(err, ErrWeakPassword) {
			httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
			return
		}
		httpx.Error(w, http.StatusBadRequest, "RESET_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "USER_RESET_PASSWORD", EntityType: "USER", EntityID: targetID.String(), SubjectUserID: &targetID,
			Description: "Reset password for user " + targetID.String(), IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// AdminLogin authenticates administrative accounts only.
func (h *Handler) AdminLogin(w http.ResponseWriter, r *http.Request) {
	var in LoginInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}

	if strings.TrimSpace(in.Email) == "" || in.Password == "" {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", "Email and password are required")
		return
	}
	u, err := h.svc.Authenticate(r.Context(), in)
	if err != nil {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorID: h.accountID(r.Context(), in.Email), ActorEmail: in.Email, ActorRole: "ADMIN", Action: "AUTH_ADMIN_LOGIN",
				EntityType: "USER", Description: "Admin login failed: " + in.Email,
				IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		writeLoginError(w, err)
		return
	}

	if u.Role != RoleAdmin {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorID: &u.ID, ActorEmail: u.Email, ActorRole: string(u.Role),
				Action: "AUTH_ADMIN_LOGIN", EntityType: "USER", EntityID: u.ID.String(),
				Description: "Non-admin attempted admin portal login", IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only ADMIN can access admin portal")
		return
	}

	if !h.startPortalSession(w, r, u, authz.AudienceAdmin) {
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &u.ID, ActorEmail: u.Email, ActorRole: string(u.Role),
			Action: "AUTH_ADMIN_LOGIN", EntityType: "USER", EntityID: u.ID.String(),
			Description: "Admin signed in to portal", IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
}

// RegisterSellerAuthRoutes binds the Seller Center session endpoints.
func (h *Handler) RegisterSellerAuthRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	limiter := httpx.RateLimit(15, time.Minute)
	r.With(limiter).Post("/login", h.SellerLogin)
	r.Post("/refresh", h.SellerRefresh)
	r.Post("/logout", h.SellerLogout)
	r.With(authMiddleware).Get("/me", h.Me)
	r.With(limiter, authMiddleware).Post("/change-password", h.ChangePassword)
	h.phoneRoutes(r.With(authMiddleware))
}

// SellerLogin signs in any account that owns an approved shop.
func (h *Handler) SellerLogin(w http.ResponseWriter, r *http.Request) {
	var in LoginInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4<<10)).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON format")
		return
	}
	u, err := h.svc.Authenticate(r.Context(), in)
	if err != nil {
		h.auditSellerLogin(r, h.accountID(r.Context(), in.Email), in.Email, "FAILED")
		writeLoginError(w, err)
		return
	}
	if !h.requireApprovedShop(w, r, u.ID) {
		return
	}
	if h.startPortalSession(w, r, u, authz.AudienceSeller) {
		h.auditSellerLogin(r, &u.ID, u.Email, "SUCCESS")
	}
}

// accountID links a failed sign-in to its account; unknown emails stay anonymous.
func (h *Handler) accountID(ctx context.Context, email string) *uuid.UUID {
	u, err := h.svc.UserByEmail(ctx, email)
	if err != nil {
		return nil
	}
	return &u.ID
}

func (h *Handler) auditSellerLogin(r *http.Request, userID *uuid.UUID, email, status string) {
	h.audit.Log(audit.CreateLogInput{
		ActorID: userID, ActorEmail: email, ActorRole: string(RoleSeller),
		Action: "AUTH_SELLER_LOGIN", EntityType: "USER",
		Description: "Seller Center sign-in: " + email, IPAddress: r.RemoteAddr, Status: status,
	})
}

// Status is only revealed after the password check, so it leaks nothing about other accounts.
var shopStatusErrors = map[string]string{
	"":          "ERR_SELLER_NONE",
	"PENDING":   "ERR_SELLER_PENDING",
	"REJECTED":  "ERR_SELLER_REJECTED",
	"SUSPENDED": "ERR_SELLER_SUSPENDED",
}

func (h *Handler) requireApprovedShop(w http.ResponseWriter, r *http.Request, userID uuid.UUID) bool {
	if h.shopStatus == nil {
		httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NONE", "Seller Center is not available")
		return false
	}
	status, err := h.shopStatus(r.Context(), userID)
	if err != nil {
		slog.Error("seller login shop status", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not sign in")
		return false
	}
	if status == "APPROVED" {
		return true
	}
	code, known := shopStatusErrors[status]
	if !known {
		code = "ERR_SELLER_NONE"
	}
	httpx.Error(w, http.StatusForbidden, code, "Shop is not approved")
	return false
}

// SellerRefresh rotates the Seller Center session.
func (h *Handler) SellerRefresh(w http.ResponseWriter, r *http.Request) {
	if tokens, ok := h.rotateSession(w, r, authz.AudienceSeller); ok {
		h.setSessionCookies(w, authz.AudienceSeller, tokens)
		httpx.JSON(w, http.StatusOK, map[string]any{"status": "refreshed"})
	}
}

// SellerLogout ends the Seller Center session.
func (h *Handler) SellerLogout(w http.ResponseWriter, r *http.Request) {
	if h.endSession(w, r, authz.AudienceSeller) {
		httpx.JSON(w, http.StatusOK, map[string]any{"status": "logged_out"})
	}
}

// AdminRefresh rotates the admin session.
func (h *Handler) AdminRefresh(w http.ResponseWriter, r *http.Request) {
	tokens, ok := h.rotateSession(w, r, authz.AudienceAdmin)
	if !ok {
		return
	}
	if tokens.User.Role != RoleAdmin {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only ADMIN can access admin portal")
		return
	}
	h.setSessionCookies(w, authz.AudienceAdmin, tokens)
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "refreshed"})
}

// AdminLogout ends the admin session.
func (h *Handler) AdminLogout(w http.ResponseWriter, r *http.Request) {
	if !h.endSession(w, r, authz.AudienceAdmin) {
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "logged_out"})
}

// Register creates a new user account and sets session cookies.
func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	var in RegisterInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}

	tokens, err := h.svc.Register(r.Context(), in)
	if err != nil {
		if errors.Is(err, ErrDuplicateEmail) {
			httpx.Error(w, http.StatusConflict, "EMAIL_EXISTS", "Email address is already in use")
			return
		}
		if errors.Is(err, ErrWeakPassword) {
			httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
			return
		}
		if errors.Is(err, ErrInvalidInput) {
			httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", err.Error())
			return
		}
		if errors.Is(err, ErrConsentRequired) {
			httpx.Error(w, http.StatusBadRequest, "ERR_CONSENT_REQUIRED", err.Error())
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL", "Could not complete registration")
		return
	}

	if tokens.AccessToken != "" {
		h.setSessionCookies(w, authz.AudienceWeb, tokens)
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &tokens.User.ID, ActorEmail: tokens.User.Email, ActorRole: string(tokens.User.Role),
			Action: "AUTH_REGISTER", EntityType: "USER", EntityID: tokens.User.ID.String(),
			Description: "New account registered: " + tokens.User.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{
		"user":                  tokens.User,
		"verification_required": tokens.AccessToken == "",
	})
}

// Login validates user credentials and issues authentication cookies.
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var in LoginInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}

	if strings.TrimSpace(in.Email) == "" || in.Password == "" {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", "Email and password are required")
		return
	}
	tokens, err := h.svc.Login(r.Context(), in)
	if err != nil {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorID: h.accountID(r.Context(), in.Email), ActorEmail: in.Email, ActorRole: "CUSTOMER", Action: "AUTH_LOGIN",
				EntityType: "USER", Description: "Customer login failed: " + in.Email,
				IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		writeLoginError(w, err)
		return
	}

	h.setSessionCookies(w, authz.AudienceWeb, tokens)
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &tokens.User.ID, ActorEmail: tokens.User.Email, ActorRole: string(tokens.User.Role),
			Action: "AUTH_LOGIN", EntityType: "USER", EntityID: tokens.User.ID.String(),
			Description: "User signed in: " + tokens.User.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"user": tokens.User,
	})
}

// Me retrieves current user profile using request actor context.
func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing authentication")
		return
	}

	u, err := h.svc.GetUserByID(r.Context(), actor.ID)
	if errors.Is(err, ErrUserNotFound) {
		httpx.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "Account does not exist")
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Could not load account")
		return
	}

	if authz.AudienceForPath(r.URL.Path) == authz.AudienceSeller {
		u.Role = RoleSeller
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"user": u})
}

// Refresh rotates the storefront session.
func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	if tokens, ok := h.rotateSession(w, r, authz.AudienceWeb); ok {
		h.setSessionCookies(w, authz.AudienceWeb, tokens)
		httpx.JSON(w, http.StatusOK, map[string]any{"status": "refreshed"})
	}
}

// Logout ends the storefront session.
func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	if !h.endSession(w, r, authz.AudienceWeb) {
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "logged_out"})
}

// ForgotPassword issues a 6-digit OTP for password recovery.
func (h *Handler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Malformed JSON body")
		return
	}
	rec, code, err := h.svc.IssuePasswordResetOTP(r.Context(), body.Email, "USER")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_EMAIL", err.Error())
		return
	}
	resp := map[string]any{"sent": true}
	if rec != nil && code != "" {
		if h.mailer != nil && h.mailer.IsConfigured() {
			if sendErr := h.mailer.SendPasswordResetOTP(body.Email, code); sendErr != nil {
				errStr := sendErr.Error()
				_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "FAILED", &errStr)
				httpx.Error(w, http.StatusInternalServerError, "ERR_EMAIL_SEND", "Failed to send OTP email")
				return
			}
			_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "SENT", nil)
			resp["email_dispatched"] = true
		} else if h.environment == "development" {
			_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "DEV_FALLBACK", nil)
			resp["dev_otp"] = code
		}
	}
	httpx.JSON(w, http.StatusOK, resp)
}

// AdminListResetOTPs returns paginated password reset OTP logs for admin diagnostics.
func (h *Handler) AdminListResetOTPs(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.svc.ListResetOTPs(r.Context(), q.Get("status"), q.Get("search"), q.Get("date_from"), q.Get("date_to"), page, limit)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to list OTP logs")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminResendResetOTP generates a new 6-digit OTP and dispatches it via SMTP email.
func (h *Handler) AdminResendResetOTP(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Malformed JSON body")
		return
	}
	h.auditOTP(r, actor, "USER_OTP_RESEND", body.Email, "SUCCESS")
	rec, code, err := h.svc.IssuePasswordResetOTP(r.Context(), body.Email, "ADMIN_RESEND")
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_EMAIL", err.Error())
		return
	}
	if rec == nil || code == "" {
		httpx.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "Active account not found for email")
		return
	}
	if h.mailer == nil || !h.mailer.IsConfigured() {
		if h.environment != "development" {
			httpx.Error(w, http.StatusServiceUnavailable, "ERR_EMAIL_NOT_CONFIGURED", "Email is not configured")
			return
		}
		_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "DEV_FALLBACK", nil)
		httpx.JSON(w, http.StatusOK, map[string]any{"sent": false, "dev_otp": code, "expires_at": rec.ExpiresAt})
		return
	}
	if sendErr := h.mailer.SendPasswordResetOTP(rec.Email, code); sendErr != nil {
		errStr := sendErr.Error()
		_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "FAILED", &errStr)
		httpx.Error(w, http.StatusInternalServerError, "ERR_EMAIL_SEND", errStr)
		return
	}
	_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "SENT", nil)
	httpx.JSON(w, http.StatusOK, map[string]any{"sent": true, "expires_at": rec.ExpiresAt})
}

// AdminIssueSupportOTP creates a 10-minute OTP returned once for manual support via Zalo/Hotline.
func (h *Handler) AdminIssueSupportOTP(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Malformed JSON body")
		return
	}
	rec, code, err := h.svc.IssuePasswordResetOTP(r.Context(), body.Email, "ADMIN_SUPPORT")
	if errors.Is(err, ErrOTPTargetAdmin) {
		h.auditOTP(r, actor, "USER_SUPPORT_OTP", body.Email, "FAILED")
		httpx.Error(w, http.StatusForbidden, "ERR_OTP_ADMIN_TARGET", err.Error())
		return
	}
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_EMAIL", err.Error())
		return
	}
	if rec == nil || code == "" {
		httpx.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "Active account not found for email")
		return
	}
	h.auditOTP(r, actor, "USER_SUPPORT_OTP", rec.Email, "SUCCESS")
	_ = h.svc.UpdateOTPDelivery(r.Context(), rec.ID, "SUPPORT_MANUAL", nil)
	httpx.JSON(w, http.StatusOK, map[string]any{
		"otp":        code,
		"email":      rec.Email,
		"expires_at": rec.ExpiresAt,
	})
}

func (h *Handler) auditOTP(r *http.Request, actor authz.Actor, action, email, status string) {
	if h.audit == nil {
		return
	}
	h.audit.Log(audit.CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
		Action: action, EntityType: "USER", EntityID: email, SubjectUserID: h.accountID(r.Context(), email),
		Description: "Password reset code requested for " + email, IPAddress: r.RemoteAddr, Status: status,
	})
}

// ResetPassword verifies the 6-digit OTP and applies a new password.
func (h *Handler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email       string `json:"email"`
		OTP         string `json:"otp"`
		NewPassword string `json:"new_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_JSON", "Malformed JSON body")
		return
	}
	if err := h.svc.VerifyAndResetPassword(r.Context(), body.Email, body.OTP, body.NewPassword); err != nil {
		switch {
		case errors.Is(err, ErrWeakPassword):
			httpx.Error(w, http.StatusBadRequest, "WEAK_PASSWORD", err.Error())
		case errors.Is(err, ErrInvalidOTP):
			httpx.Error(w, http.StatusBadRequest, "INVALID_OTP", err.Error())
		default:
			httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to reset password")
		}
		return
	}
	if u, err := h.svc.UserByEmail(r.Context(), body.Email); err != nil {
		slog.Warn("audit password reset", "error", err)
	} else {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &u.ID, ActorEmail: u.Email, ActorRole: string(u.Role),
			Action: "AUTH_PASSWORD_RESET", EntityType: "USER", EntityID: u.ID.String(),
			Description: "Password reset by emailed code", IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]bool{"reset": true})
}
