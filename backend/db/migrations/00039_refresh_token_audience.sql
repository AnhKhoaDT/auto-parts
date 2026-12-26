-- +goose Up
-- Existing sessions are storefront ones; admin and seller accounts sign in again.
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'web';

-- +goose Down
ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS audience;
