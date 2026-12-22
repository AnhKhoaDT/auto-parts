-- +goose Up
CREATE TABLE IF NOT EXISTS order_status_history (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id   UUID        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status     VARCHAR(32) NOT NULL,
    note       TEXT        NOT NULL DEFAULT '',
    actor      VARCHAR(16) NOT NULL DEFAULT 'SYSTEM', -- USER | ADMIN | SYSTEM
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_history_order_id ON order_status_history(order_id);

-- Backfill existing orders that do not have any history entry yet.
INSERT INTO order_status_history (order_id, status, note, actor, created_at)
SELECT o.id, o.status, '', 'SYSTEM', o.created_at
FROM orders o
WHERE NOT EXISTS (
    SELECT 1 FROM order_status_history h WHERE h.order_id = o.id
);

-- +goose Down
DROP TABLE IF EXISTS order_status_history;
