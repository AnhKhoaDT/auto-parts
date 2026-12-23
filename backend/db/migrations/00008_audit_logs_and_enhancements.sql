-- +goose Up
-- Audit logs, inventory shelf metadata, B2B province filtering, and EV/Gasoline vehicle seeds.

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255) NOT NULL DEFAULT '',
    actor_role VARCHAR(50) NOT NULL DEFAULT 'SYSTEM',
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    metadata JSONB,
    ip_address VARCHAR(64) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'SUCCESS',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_role ON audit_logs(actor_role);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_type ON audit_logs(entity_type);

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS min_stock_threshold INT NOT NULL DEFAULT 10,
    ADD COLUMN IF NOT EXISTS warehouse_location VARCHAR(64) NOT NULL DEFAULT 'HCM-A1-K01';

UPDATE products SET warehouse_location = 'HCM-A2-K03', min_stock_threshold = 10 WHERE oem_number = '04465-0D150';
UPDATE products SET warehouse_location = 'HCM-B1-K08', min_stock_threshold = 20 WHERE oem_number = '90919-01253';
UPDATE products SET warehouse_location = 'HN-C3-K12', min_stock_threshold = 15 WHERE oem_number = '0986-AF3-018';
UPDATE products SET warehouse_location = 'HN-A1-K05', min_stock_threshold = 8 WHERE oem_number = '48510-0D590';
UPDATE products SET warehouse_location = 'HCM-E1-K01', min_stock_threshold = 12 WHERE oem_number = '08880-83389';
UPDATE products SET warehouse_location = 'HCM-D1-K02', min_stock_threshold = 5 WHERE oem_number = '88310-0D330';

ALTER TABLE b2b_garages
    ADD COLUMN IF NOT EXISTS province VARCHAR(100) NOT NULL DEFAULT 'TP. Hồ Chí Minh';

UPDATE b2b_garages SET province = 'Hà Nội' WHERE code = 'KV-GAR-03';

CREATE INDEX IF NOT EXISTS idx_b2b_garages_province ON b2b_garages(province);
CREATE INDEX IF NOT EXISTS idx_order_items_oem ON order_items(oem_number);

-- Backfill product_id for seeded or legacy order_items matching OEM number
UPDATE order_items oi
SET product_id = p.id
FROM products p
WHERE oi.product_id IS NULL
  AND oi.oem_number != ''
  AND oi.oem_number = p.oem_number;

-- Expand vehicle registry with popular EV, Hybrid, Diesel, and Gasoline models in Vietnam
INSERT INTO vehicles (make, model, year_from, year_to, engine, fuel_type) VALUES
('VinFast', 'VF 3', 2024, 2026, 'Motor Điện 32kW (LFP)', 'ELECTRIC'),
('VinFast', 'VF 5 Plus', 2023, 2026, 'Motor Điện 100kW (LFP)', 'ELECTRIC'),
('VinFast', 'VF 8', 2022, 2026, 'Dual Motor AWD 300kW', 'ELECTRIC'),
('VinFast', 'VF 9', 2023, 2026, 'Dual Motor AWD 300kW', 'ELECTRIC'),
('Hyundai', 'Ioniq 5', 2023, 2026, 'Electric 160kW (72.6kWh)', 'ELECTRIC'),
('BYD', 'Atto 3', 2024, 2026, 'Electric 150kW Blade Battery', 'ELECTRIC'),
('Toyota', 'Camry', 2019, 2025, '2.5L Dynamic Force / Hybrid', 'HYBRID'),
('Toyota', 'Fortuner', 2018, 2025, '2.4L 2GD-FTV Diesel', 'DIESEL'),
('Hyundai', 'SantaFe', 2021, 2025, '2.2L Smartstream Diesel', 'DIESEL'),
('Kia', 'Seltos', 2020, 2025, '1.4L Kappa T-GDi (Xăng)', 'GASOLINE'),
('Mazda', 'CX-5', 2019, 2025, '2.0L SkyActiv-G (Xăng)', 'GASOLINE')
ON CONFLICT (make, model, year_from, year_to, engine) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS audit_logs;
