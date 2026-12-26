-- +goose Up
-- Wholesale used to need ENABLE_B2B_WHOLESALE as well, so the admin switch starts off.
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS feature_flags JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE system_settings ALTER COLUMN feature_flags SET DEFAULT '{"b2b_garage": false, "b2b_fast_quote": true}'::jsonb;
UPDATE system_settings SET feature_flags = COALESCE(feature_flags, '{}'::jsonb) || '{"b2b_garage": false}'::jsonb;

-- +goose Down
ALTER TABLE system_settings ALTER COLUMN feature_flags SET DEFAULT '{"b2b_garage": true, "b2b_fast_quote": true}'::jsonb;
