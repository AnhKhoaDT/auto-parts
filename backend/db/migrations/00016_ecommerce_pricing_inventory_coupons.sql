-- +goose Up
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS original_price BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS reserved_quantity INT NOT NULL DEFAULT 0;

UPDATE products
SET original_price = ROUND(retail_price * 1.2)
WHERE original_price = 0 AND retail_price > 0;

ALTER TABLE system_settings
    ADD COLUMN IF NOT EXISTS express_shipping_fee BIGINT NOT NULL DEFAULT 45000,
    ADD COLUMN IF NOT EXISTS standard_shipping_fee BIGINT NOT NULL DEFAULT 25000,
    ADD COLUMN IF NOT EXISTS free_ship_threshold BIGINT NOT NULL DEFAULT 1000000;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS shipping_method TEXT NOT NULL DEFAULT 'EXPRESS',
    ADD COLUMN IF NOT EXISTS shipping_fee BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS discount_amount BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS coupon_code TEXT;

CREATE TABLE IF NOT EXISTS product_tiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    tier_key TEXT NOT NULL,
    name TEXT NOT NULL,
    badge TEXT NOT NULL DEFAULT '',
    brand_name TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    retail_price BIGINT NOT NULL DEFAULT 0,
    wholesale_price BIGINT NOT NULL DEFAULT 0,
    original_price BIGINT NOT NULL DEFAULT 0,
    stock_quantity INT NOT NULL DEFAULT 0,
    warranty_months INT NOT NULL DEFAULT 12,
    durability TEXT NOT NULL DEFAULT '99%',
    description TEXT NOT NULL DEFAULT '',
    is_recommended BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_tiers_product_id ON product_tiers(product_id);

-- Seed default 3-tier comparison rows for existing products so admin can customize them immediately.
INSERT INTO product_tiers (product_id, tier_key, name, badge, brand_name, country, retail_price, wholesale_price, original_price, stock_quantity, warranty_months, durability, description, is_recommended, sort_order)
SELECT
    p.id,
    'GENUINE',
    'Chính Hãng (Genuine)',
    'Hàng Hãng',
    COALESCE(b.name, 'OEM') || ' Genuine Parts',
    COALESCE(b.country, 'Nhật Bản'),
    ROUND(p.retail_price * 1.5 / 10000.0) * 10000,
    ROUND(p.wholesale_price * 1.45 / 10000.0) * 10000,
    ROUND(p.retail_price * 1.75 / 10000.0) * 10000,
    GREATEST(1, p.stock_quantity / 2),
    GREATEST(18, p.warranty_months),
    '100%',
    'Đóng gói bao bì hãng xe, độ bền chuẩn 100%, bảo hành dài hạn.',
    FALSE,
    1
FROM products p
LEFT JOIN brands b ON b.id = p.brand_id
WHERE NOT EXISTS (SELECT 1 FROM product_tiers pt WHERE pt.product_id = p.id);

INSERT INTO product_tiers (product_id, tier_key, name, badge, brand_name, country, retail_price, wholesale_price, original_price, stock_quantity, warranty_months, durability, description, is_recommended, sort_order)
SELECT
    p.id,
    'OEM_GENUINE',
    'OEM Cung Ứng Hãng (Khuyên Dùng)',
    'Lựa chọn tối ưu',
    COALESCE(b.name, 'Denso / Bosch OEM'),
    COALESCE(b.country, 'Nhật Bản'),
    p.retail_price,
    p.wholesale_price,
    p.original_price,
    p.stock_quantity,
    p.warranty_months,
    '99%',
    'Sản xuất từ nhà máy OEM cấp 1, độ bền 99%, tối ưu chi phí vận hành.',
    TRUE,
    2
FROM products p
LEFT JOIN brands b ON b.id = p.brand_id
WHERE NOT EXISTS (SELECT 1 FROM product_tiers pt WHERE pt.product_id = p.id AND pt.tier_key = 'OEM_GENUINE');

INSERT INTO product_tiers (product_id, tier_key, name, badge, brand_name, country, retail_price, wholesale_price, original_price, stock_quantity, warranty_months, durability, description, is_recommended, sort_order)
SELECT
    p.id,
    'AFTERMARKET_PREMIUM',
    'Thay Thế Tiết Kiệm (Aftermarket)',
    'Tiết kiệm',
    'MK Kashiyama / 555 Japan',
    'Nhật Bản / Indonesia',
    ROUND(p.retail_price * 0.65 / 10000.0) * 10000,
    ROUND(p.wholesale_price * 0.68 / 10000.0) * 10000,
    ROUND(p.retail_price * 0.8 / 10000.0) * 10000,
    p.stock_quantity + 10,
    6,
    '85%',
    'Tiêu chuẩn kiểm định Nhật Bản / Đức, tối ưu chi phí cho xe chạy dịch vụ.',
    FALSE,
    3
FROM products p
WHERE NOT EXISTS (SELECT 1 FROM product_tiers pt WHERE pt.product_id = p.id AND pt.tier_key = 'AFTERMARKET_PREMIUM');

CREATE TABLE IF NOT EXISTS coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
    discount_value BIGINT NOT NULL,
    max_discount BIGINT NOT NULL DEFAULT 0,
    min_order_amount BIGINT NOT NULL DEFAULT 0,
    usage_limit INT NOT NULL DEFAULT 0,
    used_count INT NOT NULL DEFAULT 0,
    starts_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO coupons (code, description, discount_type, discount_value, max_discount, min_order_amount, usage_limit, is_active)
VALUES
    ('KVWELCOME10', 'Giảm 10% tối đa 150.000đ cho đơn từ 300.000đ', 'PERCENT', 10, 150000, 300000, 500, TRUE),
    ('GARA50K', 'Giảm trực tiếp 50.000đ cho đơn phụ tùng từ 500.000đ', 'FIXED', 50000, 50000, 500000, 300, TRUE)
ON CONFLICT (code) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS coupons;
DROP TABLE IF EXISTS product_tiers;
ALTER TABLE orders
    DROP COLUMN IF EXISTS coupon_code,
    DROP COLUMN IF EXISTS discount_amount,
    DROP COLUMN IF EXISTS shipping_fee,
    DROP COLUMN IF EXISTS shipping_method;
ALTER TABLE system_settings
    DROP COLUMN IF EXISTS free_ship_threshold,
    DROP COLUMN IF EXISTS standard_shipping_fee,
    DROP COLUMN IF EXISTS express_shipping_fee;
ALTER TABLE products
    DROP COLUMN IF EXISTS reserved_quantity,
    DROP COLUMN IF EXISTS original_price;
