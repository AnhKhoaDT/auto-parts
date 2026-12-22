-- +goose Up
-- Backfill: void all warranties that belong to already-cancelled orders.
UPDATE warranties
SET    status     = 'VOIDED',
       updated_at = NOW()
WHERE  order_id IN (
           SELECT id FROM orders WHERE status = 'DA_HUY'
       )
  AND  status NOT IN ('VOIDED', 'EXPIRED');

-- +goose Down
-- Cannot safely restore previous statuses; no-op rollback.
