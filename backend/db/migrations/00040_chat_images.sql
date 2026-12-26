-- +goose Up
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE support_messages DROP COLUMN IF EXISTS image_url;
