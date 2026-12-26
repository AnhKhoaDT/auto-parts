-- +goose Up
ALTER TABLE platform_fee_settings ADD COLUMN IF NOT EXISTS fee_notice_days INT NOT NULL DEFAULT 20 CHECK (fee_notice_days BETWEEN 0 AND 365);

-- +goose Down
ALTER TABLE platform_fee_settings DROP COLUMN IF EXISTS fee_notice_days;
