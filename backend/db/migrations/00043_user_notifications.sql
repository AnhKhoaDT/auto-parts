-- +goose Up
CREATE TABLE IF NOT EXISTS user_notifications (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    audience    text NOT NULL CHECK (audience IN ('web', 'seller')),
    type        text NOT NULL,
    data        jsonb NOT NULL DEFAULT '{}',
    is_read     boolean NOT NULL DEFAULT FALSE,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_owner ON user_notifications (user_id, audience, created_at DESC);

-- The Seller Center used a shipping status the rest of the system never knew.
UPDATE orders SET status = 'DANG_GIAO_2H' WHERE status = 'DANG_GIAO';

-- +goose Down
DROP TABLE IF EXISTS user_notifications;
