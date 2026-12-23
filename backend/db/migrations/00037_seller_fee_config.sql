-- +goose Up
-- Add global platform_fee_settings and per-seller fee override columns.

CREATE TABLE IF NOT EXISTS platform_fee_settings (
    id VARCHAR(32) PRIMARY KEY DEFAULT 'default',
    fee_mode VARCHAR(24) NOT NULL DEFAULT 'PERCENT',
    default_commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
    default_monthly_fee BIGINT NOT NULL DEFAULT 0,
    free_from TIMESTAMPTZ,
    free_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_platform_fee_mode CHECK (fee_mode IN ('PERCENT', 'MONTHLY_FIXED', 'FREE'))
);

INSERT INTO platform_fee_settings (id, fee_mode, default_commission_rate, default_monthly_fee)
VALUES ('default', 'PERCENT', 0, 0)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE sellers
    ADD COLUMN IF NOT EXISTS fee_mode VARCHAR(24) NOT NULL DEFAULT 'DEFAULT',
    ADD COLUMN IF NOT EXISTS monthly_fee BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS free_until TIMESTAMPTZ;

ALTER TABLE sellers DROP CONSTRAINT IF EXISTS chk_sellers_fee_mode;
ALTER TABLE sellers ADD CONSTRAINT chk_sellers_fee_mode CHECK (fee_mode IN ('DEFAULT', 'PERCENT', 'MONTHLY_FIXED', 'FREE'));

-- +goose Down
ALTER TABLE sellers DROP CONSTRAINT IF EXISTS chk_sellers_fee_mode;
ALTER TABLE sellers
    DROP COLUMN IF EXISTS free_until,
    DROP COLUMN IF EXISTS monthly_fee,
    DROP COLUMN IF EXISTS fee_mode;

DROP TABLE IF EXISTS platform_fee_settings;
