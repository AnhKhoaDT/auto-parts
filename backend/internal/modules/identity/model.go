package identity

import (
	"time"

	"github.com/google/uuid"
)

// Role defines user access level in role-based authorization.
type Role string

const (
	RoleCustomer Role = "CUSTOMER"
	RoleSeller   Role = "SELLER"
	RoleGarage   Role = "GARAGE"
	RoleAdmin    Role = "ADMIN"
)

// User represents an account entity stored in the database.
type User struct {
	ID            uuid.UUID `json:"id"`
	Email         string    `json:"email"`
	PasswordHash  string    `json:"-"`
	FullName      string    `json:"full_name"`
	Phone         *string   `json:"phone,omitempty"`
	Role          Role      `json:"role"`
	IsActive      bool      `json:"is_active"`
	PartnerCode   *string   `json:"partner_code,omitempty"`
	PartnerStatus *string   `json:"partner_status,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
	TermsVersion  string    `json:"-"`
	Activated     bool      `json:"activated"`
}

// RefreshToken tracks active sessions and prevents token replay.
type RefreshToken struct {
	ID        uuid.UUID  `json:"id"`
	UserID    uuid.UUID  `json:"user_id"`
	TokenHash string     `json:"-"`
	Audience  string     `json:"-"`
	ExpiresAt time.Time  `json:"expires_at"`
	RevokedAt *time.Time `json:"revoked_at,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
}

// RegisterInput holds request data for user creation.
type RegisterInput struct {
	Email    string  `json:"email"`
	Password string  `json:"password"`
	FullName string  `json:"full_name"`
	Phone    *string `json:"phone,omitempty"`
	Role     *Role   `json:"role,omitempty"`
	// AcceptTerms is the unticked-by-default consent to the terms and privacy policy.
	AcceptTerms bool `json:"accept_terms"`
}

// LoginInput holds user credentials for authentication.
type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// AuthTokens encapsulates access and refresh token pair.
type AuthTokens struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
	User         User      `json:"user"`
	ExpiresAt    time.Time `json:"expires_at"`
}

// PaginatedUsers wraps paginated user accounts for admin management.
type PaginatedUsers struct {
	Items      []User `json:"items"`
	Total      int    `json:"total"`
	Page       int    `json:"page"`
	Limit      int    `json:"limit"`
	TotalPages int    `json:"totalPages"`
}

// AdminCreateUserInput defines payload for admin creating a user account.
type AdminCreateUserInput struct {
	Email    string  `json:"email"`
	Password string  `json:"password"`
	FullName string  `json:"full_name"`
	Phone    *string `json:"phone,omitempty"`
	Role     Role    `json:"role"`
	IsActive *bool   `json:"is_active,omitempty"`
}

// AdminUpdateUserInput defines partial updates for an existing user account.
type AdminUpdateUserInput struct {
	FullName *string `json:"full_name,omitempty"`
	Phone    *string `json:"phone,omitempty"`
	Role     *Role   `json:"role,omitempty"`
	IsActive *bool   `json:"is_active,omitempty"`
}

// AdminResetPasswordInput defines password reset payload by admin.
type AdminResetPasswordInput struct {
	NewPassword string `json:"new_password"`
}

// PasswordResetOTP tracks password reset OTP lifecycle and email delivery status.
type PasswordResetOTP struct {
	ID             uuid.UUID  `json:"id"`
	UserID         *uuid.UUID `json:"user_id,omitempty"`
	Email          string     `json:"email"`
	OTPHash        string     `json:"-"`
	Status         string     `json:"status"`
	DeliveryStatus string     `json:"delivery_status"`
	DeliveryError  *string    `json:"delivery_error,omitempty"`
	Attempts       int        `json:"attempts"`
	IssuedBy       string     `json:"issued_by"`
	ExpiresAt      time.Time  `json:"expires_at"`
	UsedAt         *time.Time `json:"used_at,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
}

// PaginatedOTPs wraps paginated OTP reset logs for admin portal.
type PaginatedOTPs struct {
	Items      []PasswordResetOTP `json:"items"`
	Total      int                `json:"total"`
	Page       int                `json:"page"`
	Limit      int                `json:"limit"`
	TotalPages int                `json:"totalPages"`
}
