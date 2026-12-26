package authz

import "strings"

// Audiences name the portal a session belongs to; a token is only valid in its own portal.
const (
	AudienceWeb    = "web"
	AudienceSeller = "seller"
	AudienceAdmin  = "admin"
)

// AudienceForPath returns the only portal whose session the API path accepts.
func AudienceForPath(path string) string {
	switch {
	case strings.HasPrefix(path, "/api/v1/admin/"):
		return AudienceAdmin
	case strings.HasPrefix(path, "/api/v1/seller/"):
		return AudienceSeller
	default:
		return AudienceWeb
	}
}

// AccessCookie names the access token cookie of a portal.
func AccessCookie(audience string) string {
	if audience == AudienceWeb {
		return "kv_access_token"
	}
	return "kv_" + audience + "_access_token"
}
