-- +goose Up
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES coupons(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS platform_subsidy BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS transfer_reported_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_user_idempotency
    ON orders (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS uq_orders_user_idempotency;
ALTER TABLE orders
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS transfer_reported_at,
    DROP COLUMN IF EXISTS platform_subsidy,
    DROP COLUMN IF EXISTS coupon_id;
