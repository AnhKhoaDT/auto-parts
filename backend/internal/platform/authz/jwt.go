package authz

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"autoparts-backend/internal/platform/httpx"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type contextKey struct{}

// Actor represents an authenticated identity extracted from token claims.
type Actor struct {
	ID    uuid.UUID
	Email string
	Role  string
}

// RequireAuth middleware verifies access token from cookie or Authorization header.
func RequireAuth(jwtSecret string) func(http.Handler) http.Handler {
	secretBytes := []byte(jwtSecret)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			tokenString := extractToken(r)
			if tokenString == "" {
				httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Missing authentication token")
				return
			}

			actor, code, msg := parseActorFromToken(tokenString, secretBytes, AudienceForPath(r.URL.Path))
			if code != "" {
				httpx.Error(w, http.StatusUnauthorized, code, msg)
				return
			}

			ctx := context.WithValue(r.Context(), contextKey{}, actor)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// OptionalAuth lets guests through but rejects a stale session, so the client rotates it
// instead of silently acting as a guest.
func OptionalAuth(jwtSecret string) func(http.Handler) http.Handler {
	secretBytes := []byte(jwtSecret)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if tokenString := extractToken(r); tokenString != "" {
				actor, code, msg := parseActorFromToken(tokenString, secretBytes, AudienceForPath(r.URL.Path))
				if code != "" {
					httpx.Error(w, http.StatusUnauthorized, code, msg)
					return
				}
				r = r.WithContext(context.WithValue(r.Context(), contextKey{}, actor))
			}
			next.ServeHTTP(w, r)
		})
	}
}

func parseActorFromToken(tokenString string, secretBytes []byte, audience string) (Actor, string, string) {
	claims := jwt.MapClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return secretBytes, nil
	})

	if err != nil || !token.Valid {
		return Actor{}, "INVALID_TOKEN", "Token is invalid or expired"
	}

	if aud, _ := claims["aud"].(string); aud != audience {
		return Actor{}, "INVALID_TOKEN", "Token does not belong to this portal"
	}

	subStr, _ := claims["sub"].(string)
	userID, err := uuid.Parse(subStr)
	if err != nil {
		return Actor{}, "INVALID_TOKEN", "Malformed user identifier in token"
	}

	email, _ := claims["email"].(string)
	role, _ := claims["role"].(string)

	return Actor{
		ID:    userID,
		Email: email,
		Role:  role,
	}, "", ""
}

// GetActor extracts the authenticated actor from request context.
func GetActor(ctx context.Context) (Actor, error) {
	actor, ok := ctx.Value(contextKey{}).(Actor)
	if !ok {
		return Actor{}, errors.New("unauthorized: actor not found in context")
	}
	return actor, nil
}

// extractToken reads the Bearer header, else the cookie of the path's own portal.
func extractToken(r *http.Request) string {
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		return strings.TrimPrefix(authHeader, "Bearer ")
	}
	if cookie, err := r.Cookie(AccessCookie(AudienceForPath(r.URL.Path))); err == nil {
		return cookie.Value
	}
	return ""
}
