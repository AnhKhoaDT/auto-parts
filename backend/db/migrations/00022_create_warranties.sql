-- +goose Up
CREATE TABLE IF NOT EXISTS warranties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warranty_code VARCHAR(40) NOT NULL UNIQUE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_item_id UUID REFERENCES order_items(id) ON DELETE SET NULL,
    order_code VARCHAR(32) NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    part_name VARCHAR(255) NOT NULL,
    oem_number VARCHAR(64) NOT NULL DEFAULT '',
    brand_name VARCHAR(128) NOT NULL DEFAULT '',
    warranty_months INT NOT NULL DEFAULT 12,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    vehicle_model VARCHAR(128) NOT NULL DEFAULT '',
    license_plate VARCHAR(32) NOT NULL DEFAULT '',
    vin VARCHAR(32) NOT NULL DEFAULT '',
    odometer_km VARCHAR(32) NOT NULL DEFAULT '',
    installed_garage VARCHAR(128) NOT NULL DEFAULT '',
    activated_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warranties_order_code ON warranties(order_code);
CREATE INDEX IF NOT EXISTS idx_warranties_user_id ON warranties(user_id);

-- Backfill warranty records for existing non-cancelled orders.
INSERT INTO warranties (
    warranty_code, order_id, order_item_id, order_code, user_id, product_id,
    part_name, oem_number, brand_name, warranty_months, status,
    created_at, updated_at
)
SELECT
    'KV-WAR-' || TO_CHAR(o.created_at, 'YYYY') || '-' || UPPER(SUBSTRING(REPLACE(oi.id::TEXT, '-', ''), 1, 6)),
    o.id,
    oi.id,
    o.order_code,
    o.user_id,
    oi.product_id,
    oi.product_name,
    COALESCE(oi.oem_number, ''),
    COALESCE(pt.brand_name, b.name, 'Phụ tùng Ô tô KV'),
    COALESCE(NULLIF(pt.warranty_months, 0), NULLIF(p.warranty_months, 0), 12),
    'PENDING',
    o.created_at,
    NOW()
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
LEFT JOIN products p ON p.id = oi.product_id
LEFT JOIN brands b ON b.id = p.brand_id
LEFT JOIN product_tiers pt ON pt.id = oi.tier_id
WHERE o.status <> 'DA_HUY'
ON CONFLICT (warranty_code) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS warranties;
