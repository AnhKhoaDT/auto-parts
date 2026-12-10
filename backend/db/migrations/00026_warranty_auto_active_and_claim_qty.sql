-- +goose Up
ALTER TABLE warranties
    ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 1;

UPDATE warranties w
SET quantity = GREATEST(1, oi.quantity)
FROM order_items oi
WHERE w.order_item_id = oi.id;

-- Auto-activate existing PENDING warranties using order creation timestamp.
UPDATE warranties
SET status = 'ACTIVE',
    activated_at = COALESCE(activated_at, created_at),
    expires_at = COALESCE(expires_at, created_at + make_interval(months => warranty_months)),
    updated_at = NOW()
WHERE status = 'PENDING';

ALTER TABLE warranty_claims
    ADD COLUMN IF NOT EXISTS claim_quantity INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS vehicle_model VARCHAR(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS license_plate VARCHAR(32) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS vin VARCHAR(32) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS odometer_km VARCHAR(32) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS installed_garage VARCHAR(160) NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE warranty_claims
    DROP COLUMN IF EXISTS installed_garage,
    DROP COLUMN IF EXISTS odometer_km,
    DROP COLUMN IF EXISTS vin,
    DROP COLUMN IF EXISTS license_plate,
    DROP COLUMN IF EXISTS vehicle_model,
    DROP COLUMN IF EXISTS claim_quantity;

ALTER TABLE warranties
    DROP COLUMN IF EXISTS quantity;
