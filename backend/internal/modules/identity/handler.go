package identity

import (
	"encoding/json"
	"errors"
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

// Handler exposes HTTP controllers for authentication and session management.
type Handler struct {
	svc         *Service
	environment string
	audit       *audit.Service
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
	r.Post("/register", h.Register)
	r.Post("/login", h.Login)
	r.Post("/refresh", h.Refresh)
	r.Post("/logout", h.Logout)

	r.Group(func(protected chi.Router) {
		protected.Use(authMiddleware)
		protected.Get("/me", h.Me)
	})
}

// RegisterAdminRoutes binds administration endpoints requiring elevated privileges.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Post("/login", h.AdminLogin)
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
	res, err := h.svc.ListUsers(r.Context(), q.Get("role"), q.Get("status"), q.Get("search"), page, limit)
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
		httpx.Error(w, http.StatusBadRequest, "UPDATE_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "USER_UPDATE", EntityType: "USER", EntityID: updated.ID.String(),
			Description: "Updated user " + updated.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"user": updated})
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
		httpx.Error(w, http.StatusBadRequest, "RESET_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "USER_RESET_PASSWORD", EntityType: "USER", EntityID: targetID.String(),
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

	tokens, err := h.svc.Login(r.Context(), in)
	if err != nil {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorEmail: in.Email, ActorRole: "ADMIN", Action: "AUTH_ADMIN_LOGIN",
				EntityType: "USER", Description: "Admin login failed: " + in.Email,
				IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		httpx.Error(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Incorrect email or password")
		return
	}

	if tokens.User.Role != RoleAdmin {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorID: &tokens.User.ID, ActorEmail: tokens.User.Email, ActorRole: string(tokens.User.Role),
				Action: "AUTH_ADMIN_LOGIN", EntityType: "USER", EntityID: tokens.User.ID.String(),
				Description: "Non-admin attempted admin portal login", IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only ADMIN can access admin portal")
		return
	}

	h.setAdminAuthCookies(w, tokens)
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &tokens.User.ID, ActorEmail: tokens.User.Email, ActorRole: string(tokens.User.Role),
			Action: "AUTH_ADMIN_LOGIN", EntityType: "USER", EntityID: tokens.User.ID.String(),
			Description: "Admin signed in to portal", IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"user": tokens.User,
	})
}

// AdminRefresh verifies admin refresh token and issues fresh admin session cookies.
func (h *Handler) AdminRefresh(w http.ResponseWriter, r *http.Request) {
	rawToken := ""
	if cookie, err := r.Cookie("kv_admin_refresh_token"); err == nil && cookie.Value != "" {
		rawToken = cookie.Value
	} else if cookie, err := r.Cookie("refresh_token"); err == nil && cookie.Value != "" {
		rawToken = cookie.Value
	}

	if rawToken == "" {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing admin refresh token cookie")
		return
	}

	tokens, err := h.svc.Refresh(r.Context(), rawToken)
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "SESSION_EXPIRED", "Session expired, please login again")
		return
	}

	if tokens.User.Role != RoleAdmin {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Only ADMIN can refresh admin session")
		return
	}

	h.setAdminAuthCookies(w, tokens)
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "refreshed"})
}

// AdminLogout terminates active administrative authentication cookies.
func (h *Handler) AdminLogout(w http.ResponseWriter, r *http.Request) {
	isSecure := h.environment == "production"

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_admin_access_token",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_admin_refresh_token",
		Value:    "",
		Path:     "/api/v1/admin/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorRole: "ADMIN", Action: "AUTH_ADMIN_LOGOUT", EntityType: "USER",
			Description: "Admin signed out from portal", IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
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
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL", "Could not complete registration")
		return
	}

	h.setUserAuthCookies(w, tokens)
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &tokens.User.ID, ActorEmail: tokens.User.Email, ActorRole: string(tokens.User.Role),
			Action: "AUTH_REGISTER", EntityType: "USER", EntityID: tokens.User.ID.String(),
			Description: "New account registered: " + tokens.User.Email, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{
		"user": tokens.User,
	})
}

// Login validates user credentials and issues authentication cookies.
func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var in LoginInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Malformed JSON request body")
		return
	}

	tokens, err := h.svc.Login(r.Context(), in)
	if err != nil {
		if h.audit != nil {
			h.audit.Log(audit.CreateLogInput{
				ActorEmail: in.Email, ActorRole: "CUSTOMER", Action: "AUTH_LOGIN",
				EntityType: "USER", Description: "Customer login failed: " + in.Email,
				IPAddress: r.RemoteAddr, Status: "FAILED",
			})
		}
		httpx.Error(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "Incorrect email or password")
		return
	}

	h.setUserAuthCookies(w, tokens)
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
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "USER_NOT_FOUND", "Account does not exist")
		return
	}

	httpx.JSON(w, http.StatusOK, map[string]any{"user": u})
}

// Refresh handles token rotation using active customer refresh token.
func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	rawToken := ""
	if cookie, err := r.Cookie("kv_refresh_token"); err == nil && cookie.Value != "" {
		rawToken = cookie.Value
	} else if cookie, err := r.Cookie("refresh_token"); err == nil && cookie.Value != "" {
		rawToken = cookie.Value
	}

	if rawToken == "" {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing refresh token cookie")
		return
	}

	tokens, err := h.svc.Refresh(r.Context(), rawToken)
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "SESSION_EXPIRED", "Session expired, please login again")
		return
	}

	h.setUserAuthCookies(w, tokens)
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "refreshed"})
}

// Logout clears active customer authentication cookies.
func (h *Handler) Logout(w http.ResponseWriter, r *http.Request) {
	isSecure := h.environment == "production"

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_access_token",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_refresh_token",
		Value:    "",
		Path:     "/api/v1/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "access_token",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    "",
		Path:     "/api/v1/auth",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorRole: "CUSTOMER", Action: "AUTH_LOGOUT", EntityType: "USER",
			Description: "User signed out", IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"status": "logged_out"})
}

// setUserAuthCookies configures secure HttpOnly cookie headers for web client tokens.
func (h *Handler) setUserAuthCookies(w http.ResponseWriter, tokens *AuthTokens) {
	isSecure := h.environment == "production"

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_access_token",
		Value:    tokens.AccessToken,
		Path:     "/",
		Expires:  tokens.ExpiresAt,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_refresh_token",
		Value:    tokens.RefreshToken,
		Path:     "/api/v1/auth",
		Expires:  time.Now().UTC().Add(30 * 24 * time.Hour),
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

// setAdminAuthCookies configures isolated HttpOnly cookie headers for admin portal tokens.
func (h *Handler) setAdminAuthCookies(w http.ResponseWriter, tokens *AuthTokens) {
	isSecure := h.environment == "production"

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_admin_access_token",
		Value:    tokens.AccessToken,
		Path:     "/",
		Expires:  tokens.ExpiresAt,
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     "kv_admin_refresh_token",
		Value:    tokens.RefreshToken,
		Path:     "/api/v1/admin/auth",
		Expires:  time.Now().UTC().Add(30 * 24 * time.Hour),
		HttpOnly: true,
		Secure:   isSecure,
		SameSite: http.SameSiteLaxMode,
	})
}

