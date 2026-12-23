package authz

import (
	"context"
	"errors"
	"net/http"

	"autoparts-backend/internal/platform/httpx"

	"github.com/google/uuid"
)

type sellerContextKey struct{}

// SellerLookupFunc resolves the approved seller ID for an authenticated user.
type SellerLookupFunc func(ctx context.Context, userID uuid.UUID) (uuid.UUID, error)

// RequireApprovedSeller enforces that the actor owns an APPROVED seller account and binds its ID to context.
func RequireApprovedSeller(lookup SellerLookupFunc) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			actor, err := GetActor(r.Context())
			if err != nil {
				httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
				return
			}
			sellerID, err := lookup(r.Context(), actor.ID)
			if err != nil || sellerID == uuid.Nil {
				httpx.Error(w, http.StatusForbidden, "ERR_SELLER_NOT_APPROVED", "Approved seller account required")
				return
			}
			ctx := context.WithValue(r.Context(), sellerContextKey{}, sellerID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// GetSellerID extracts the verified seller ID bound by RequireApprovedSeller.
func GetSellerID(ctx context.Context) (uuid.UUID, error) {
	id, ok := ctx.Value(sellerContextKey{}).(uuid.UUID)
	if !ok || id == uuid.Nil {
		return uuid.Nil, errors.New("forbidden: seller id not found in context")
	}
	return id, nil
}
