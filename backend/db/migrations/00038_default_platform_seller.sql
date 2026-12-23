-- +goose Up
-- Rows created without an owner (admin, import, seed) belong to the platform shop.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION platform_seller_id() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT id FROM sellers WHERE code = 'PLATFORM'
$$;
-- +goose StatementEnd

ALTER TABLE products ALTER COLUMN seller_id SET DEFAULT platform_seller_id();
ALTER TABLE orders ALTER COLUMN seller_id SET DEFAULT platform_seller_id();
ALTER TABLE order_items ALTER COLUMN seller_id SET DEFAULT platform_seller_id();

-- Rates set before fee modes existed must keep applying.
UPDATE sellers SET fee_mode = 'PERCENT' WHERE fee_mode = 'DEFAULT' AND commission_rate > 0;

-- +goose Down
ALTER TABLE order_items ALTER COLUMN seller_id DROP DEFAULT;
ALTER TABLE orders ALTER COLUMN seller_id DROP DEFAULT;
ALTER TABLE products ALTER COLUMN seller_id DROP DEFAULT;
DROP FUNCTION IF EXISTS platform_seller_id();
