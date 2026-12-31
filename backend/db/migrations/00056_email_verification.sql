-- +goose Up
-- Existing and admin-created accounts default to verified; public sign-up clears it.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz DEFAULT now();

-- +goose Down
ALTER TABLE users DROP COLUMN IF EXISTS email_verified_at;
