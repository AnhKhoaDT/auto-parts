-- +goose Up
-- Supports customer checkout persistence, administrative fulfillment, and packing slips.
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code VARCHAR(50) NOT NULL UNIQUE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    customer_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    address TEXT NOT NULL,
    vin_note TEXT NOT NULL DEFAULT '',
    total_amount BIGINT NOT NULL DEFAULT 0,
    payment_method VARCHAR(50) NOT NULL DEFAULT 'VIETQR',
    status VARCHAR(50) NOT NULL DEFAULT 'DANG_XU_LY',
    vat_info JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_code);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    product_name VARCHAR(255) NOT NULL,
    oem_number VARCHAR(100) NOT NULL DEFAULT '',
    quantity INT NOT NULL DEFAULT 1,
    unit_price BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

-- Seed realistic operational orders matching existing enterprise seed records.
INSERT INTO orders (id, order_code, customer_name, phone, address, vin_note, total_amount, payment_method, status, created_at, updated_at)
VALUES 
    ('018e3a20-0001-7000-8000-000000000001', 'KV-2026-9812', 'Nguyễn Văn Khách (Gara AutoCare)', '097 3333 217', '467 An Dương Vương, P. Chợ Quán, Q.5, TP.HCM', 'Toyota Vios 1.5L (2021) - VIN: RL4BA12E0J1234567', 1440000, 'VIETQR', 'DANG_XU_LY', NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days'),
    ('018e3a20-0002-7000-8000-000000000002', 'KV-2026-9450', 'Trần Văn Bình', '091 8888 920', '88 Tam Trinh, Q. Hoàng Mai, Hà Nội', 'Toyota Corolla Cross 1.8L (2022)', 1650000, 'COD', 'DANG_GIAO_2H', NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days'),
    ('018e3a20-0003-7000-8000-000000000003', 'KV-2026-9110', 'Gara Quang Vũ', '090 9999 112', '235 Quốc Lộ 13, TP. Thủ Đức, TP.HCM', 'Mazda 3 (2020) 1.5L', 4100000, 'VIETQR', 'HOAN_THANH', NOW() - INTERVAL '4 days', NOW() - INTERVAL '4 days')
ON CONFLICT (order_code) DO NOTHING;

INSERT INTO order_items (order_id, product_name, oem_number, quantity, unit_price)
VALUES
    ('018e3a20-0001-7000-8000-000000000001', 'Bộ má phanh trước Denso Japan', '04465-0D150', 2, 370000),
    ('018e3a20-0001-7000-8000-000000000001', 'Bugi Iridium Chân Dài Denso SC20HR11', '90919-01253', 4, 175000),
    ('018e3a20-0002-7000-8000-000000000002', 'Cặp Phuộc Nhún Giảm Xóc Trước KYB Excel-G', '48510-0D590', 1, 1650000),
    ('018e3a20-0003-7000-8000-000000000003', 'Lốc Lạnh Điều Hòa Denso 10S11C Chuẩn Hãng', '88310-0D330', 1, 4100000)
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
