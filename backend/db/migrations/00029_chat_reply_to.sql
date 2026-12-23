-- +goose Up
ALTER TABLE support_messages
    ADD COLUMN IF NOT EXISTS reply_to_id UUID REFERENCES support_messages(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reply_preview TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE support_messages
    DROP COLUMN IF EXISTS reply_preview,
    DROP COLUMN IF EXISTS reply_to_id;
