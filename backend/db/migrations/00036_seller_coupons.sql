-- +goose Up
-- Scope coupons per seller so private shop vouchers remain isolated from admin and other shops.

ALTER TABLE coupons
    ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES sellers(id) ON DELETE CASCADE;

ALTER TABLE coupons
    DROP CONSTRAINT IF EXISTS coupons_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_coupons_platform_code
    ON coupons (UPPER(code))
    WHERE seller_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_coupons_seller_code
    ON coupons (seller_id, UPPER(code))
    WHERE seller_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_coupons_seller
    ON coupons (seller_id)
    WHERE seller_id IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS idx_coupons_seller;
DROP INDEX IF EXISTS uq_coupons_seller_code;
DROP INDEX IF EXISTS uq_coupons_platform_code;

-- Shop vouchers would become platform-wide once the owner column is gone.
DELETE FROM coupons WHERE seller_id IS NOT NULL;

ALTER TABLE coupons
    DROP COLUMN IF EXISTS seller_id;

ALTER TABLE coupons ADD CONSTRAINT coupons_code_key UNIQUE (code);
