-- +goose Up
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ;

UPDATE orders
SET payment_expires_at = created_at + INTERVAL '10 minutes'
WHERE status = 'CHO_THANH_TOAN' AND payment_expires_at IS NULL;

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS tier_id UUID REFERENCES product_tiers(id) ON DELETE SET NULL;

ALTER TABLE product_tiers
    ADD COLUMN IF NOT EXISTS reserved_quantity INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_orders_payment_expiry
    ON orders(status, payment_expires_at)
    WHERE status = 'CHO_THANH_TOAN';

-- +goose Down
DROP INDEX IF EXISTS idx_orders_payment_expiry;
ALTER TABLE product_tiers DROP COLUMN IF EXISTS reserved_quantity;
ALTER TABLE order_items DROP COLUMN IF EXISTS tier_id;
ALTER TABLE orders DROP COLUMN IF EXISTS payment_expires_at;
