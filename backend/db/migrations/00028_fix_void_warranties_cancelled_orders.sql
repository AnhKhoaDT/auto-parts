-- +goose Up
-- Ensure status column is wide enough for all values used in code.
ALTER TABLE warranties ALTER COLUMN status TYPE VARCHAR(32);

-- Void all warranties linked to cancelled orders that are still active/pending.
UPDATE warranties w
SET    status     = 'VOIDED',
       updated_at = NOW()
FROM   orders o
WHERE  w.order_id = o.id
  AND  o.status   = 'DA_HUY'
  AND  w.status  NOT IN ('VOIDED', 'EXPIRED');

-- +goose Down
ALTER TABLE warranties ALTER COLUMN status TYPE VARCHAR(16);
