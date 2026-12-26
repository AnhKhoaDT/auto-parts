package seller

import (
	"context"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
)

func (s *Service) auditOrderStatus(ctx context.Context, sellerID uuid.UUID, code, status, reason string) {
	actor, err := authz.GetActor(ctx)
	if err != nil {
		return
	}
	s.audit.Log(audit.CreateLogInput{
		ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: "SELLER",
		Action: "SELLER_ORDER_STATUS", EntityType: "ORDER", EntityID: code,
		Description: "Shop set order " + code + " to " + status,
		Metadata:    map[string]any{"status": status, "reason": reason, "seller_id": sellerID.String()},
		Status:      "SUCCESS",
	})
}
