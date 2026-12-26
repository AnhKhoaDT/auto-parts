package main

import (
	"context"

	"autoparts-backend/internal/modules/b2b"
	"autoparts-backend/internal/modules/catalog"
	"autoparts-backend/internal/modules/community"
	"autoparts-backend/internal/modules/identity"
	"autoparts-backend/internal/modules/notify"
	"autoparts-backend/internal/modules/order"
	"autoparts-backend/internal/modules/quote"
	"autoparts-backend/internal/modules/seller"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// accountDeletion collects each module's say on closing an account.
func accountDeletion(pool *pgxpool.Pool) ([]identity.DeletionRule, []identity.Eraser) {
	bind := func(erase func(context.Context, *pgxpool.Pool, uuid.UUID) error) identity.Eraser {
		return func(ctx context.Context, userID uuid.UUID) error { return erase(ctx, pool, userID) }
	}
	rules := []identity.DeletionRule{
		{Code: "ERR_ACCOUNT_OPEN_ORDERS", Blocks: func(ctx context.Context, userID uuid.UUID) (bool, error) {
			return order.HasOpenOrders(ctx, pool, userID)
		}},
		{Code: "ERR_ACCOUNT_DEBT", Blocks: func(ctx context.Context, userID uuid.UUID) (bool, error) {
			return b2b.HasDebt(ctx, pool, userID)
		}},
		{Code: "ERR_ACCOUNT_SHOP_OPEN_ORDERS", Blocks: func(ctx context.Context, userID uuid.UUID) (bool, error) {
			shopID, err := seller.ShopOf(ctx, pool, userID)
			if err != nil || shopID == uuid.Nil {
				return false, err
			}
			return order.HasOpenShopOrders(ctx, pool, shopID)
		}},
	}
	erasers := []identity.Eraser{
		bind(seller.CloseShopOf), bind(catalog.EraseAccount), bind(notify.EraseAccount),
		bind(community.EraseAccount), bind(quote.EraseAccount),
	}
	return rules, erasers
}
