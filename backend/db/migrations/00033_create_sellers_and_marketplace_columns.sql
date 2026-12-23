-- +goose Up
-- Create sellers table, platform shop seed, checkout_groups, payment_transactions, and seller_id columns.

CREATE TABLE IF NOT EXISTS sellers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    shop_name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(32) NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    province VARCHAR(100) NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    bank_code VARCHAR(32) NOT NULL DEFAULT '',
    bank_name VARCHAR(120) NOT NULL DEFAULT '',
    bank_account_number VARCHAR(64) NOT NULL DEFAULT '',
    bank_account_name VARCHAR(160) NOT NULL DEFAULT '',
    supports_cod BOOLEAN NOT NULL DEFAULT TRUE,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    is_platform_owned BOOLEAN NOT NULL DEFAULT FALSE,
    commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_sellers_approval_status CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'))
);

CREATE INDEX IF NOT EXISTS idx_sellers_status ON sellers(approval_status);
CREATE INDEX IF NOT EXISTS idx_sellers_slug ON sellers(slug);

-- Seed platform-owned shop so existing products and orders remain seamless.
INSERT INTO sellers (code, shop_name, slug, approval_status, is_platform_owned, supports_cod, commission_rate)
VALUES ('PLATFORM', 'Gara của Sàn', 'gara-cua-san', 'APPROVED', TRUE, TRUE, 0)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS checkout_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_code VARCHAR(32) NOT NULL UNIQUE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    total_amount BIGINT NOT NULL DEFAULT 0,
    payment_method VARCHAR(24) NOT NULL DEFAULT 'VIETQR',
    status VARCHAR(32) NOT NULL DEFAULT 'CHO_THANH_TOAN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkout_groups_user ON checkout_groups(user_id);

ALTER TABLE products ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES sellers(id);
UPDATE products SET seller_id = (SELECT id FROM sellers WHERE code = 'PLATFORM' LIMIT 1) WHERE seller_id IS NULL;
ALTER TABLE products ALTER COLUMN seller_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_seller ON products(seller_id);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES sellers(id);
UPDATE orders SET seller_id = (SELECT id FROM sellers WHERE code = 'PLATFORM' LIMIT 1) WHERE seller_id IS NULL;
ALTER TABLE orders ALTER COLUMN seller_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS parent_order_id UUID REFERENCES checkout_groups(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_amount BIGINT NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_flow VARCHAR(24) NOT NULL DEFAULT 'DIRECT_SELLER';
ALTER TABLE orders DROP CONSTRAINT IF EXISTS chk_orders_payment_flow;
ALTER TABLE orders ADD CONSTRAINT chk_orders_payment_flow CHECK (payment_flow IN ('DIRECT_SELLER', 'PLATFORM_ESCROW'));
CREATE INDEX IF NOT EXISTS idx_orders_parent ON orders(parent_order_id);

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES sellers(id);
UPDATE order_items oi
SET seller_id = COALESCE(
    (SELECT p.seller_id FROM products p WHERE p.id = oi.product_id),
    (SELECT o.seller_id FROM orders o WHERE o.id = oi.order_id),
    (SELECT id FROM sellers WHERE code = 'PLATFORM' LIMIT 1)
)
WHERE oi.seller_id IS NULL;
ALTER TABLE order_items ALTER COLUMN seller_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_order_items_seller ON order_items(seller_id);

CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(24) NOT NULL,
    provider_tx_id VARCHAR(128) NOT NULL UNIQUE,
    reference_type VARCHAR(24) NOT NULL,
    reference_id UUID NOT NULL,
    expected_amount BIGINT NOT NULL DEFAULT 0,
    paid_amount BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_payment_tx_ref_type CHECK (reference_type IN ('ORDER', 'CHECKOUT_GROUP', 'SELLER_INVOICE')),
    CONSTRAINT chk_payment_tx_status CHECK (status IN ('PENDING', 'MATCHED', 'NEEDS_REVIEW', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_ref ON payment_transactions(reference_type, reference_id);

-- +goose Down
DROP TABLE IF EXISTS payment_transactions;

ALTER TABLE order_items DROP COLUMN IF EXISTS seller_id;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS chk_orders_payment_flow;
ALTER TABLE orders DROP COLUMN IF EXISTS payment_flow;
ALTER TABLE orders DROP COLUMN IF EXISTS commission_amount;
ALTER TABLE orders DROP COLUMN IF EXISTS commission_rate;
ALTER TABLE orders DROP COLUMN IF EXISTS parent_order_id;
ALTER TABLE orders DROP COLUMN IF EXISTS seller_id;

ALTER TABLE products DROP COLUMN IF EXISTS seller_id;

DROP TABLE IF EXISTS checkout_groups;
DROP TABLE IF EXISTS sellers;
