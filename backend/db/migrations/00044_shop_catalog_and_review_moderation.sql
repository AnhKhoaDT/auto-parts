-- +goose Up
-- NULL owner means a platform-wide entry managed by Admin; otherwise only that shop sees and edits it.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES sellers(id) ON DELETE CASCADE;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES sellers(id) ON DELETE CASCADE;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS uq_vehicle_spec;
CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicle_spec_owner ON vehicles (make, model, year_from, year_to, engine, seller_id) NULLS NOT DISTINCT;

ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS reply text NOT NULL DEFAULT '';
ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT FALSE;

CREATE OR REPLACE VIEW product_stats AS
SELECT p.id AS product_id,
       COALESCE(s.sold, 0)::int AS sold_count,
       COALESCE(r.total, 0)::int AS rating_count,
       COALESCE(r.average, 0)::float8 AS rating_avg
FROM products p
LEFT JOIN (
    SELECT oi.product_id, SUM(oi.quantity) AS sold
    FROM order_items oi JOIN orders o ON o.id = oi.order_id AND o.status = 'HOAN_THANH'
    GROUP BY oi.product_id
) s ON s.product_id = p.id
LEFT JOIN (
    SELECT product_id, COUNT(*) AS total, ROUND(AVG(rating), 1) AS average
    FROM product_reviews WHERE NOT is_hidden GROUP BY product_id
) r ON r.product_id = p.id;

-- +goose Down
ALTER TABLE product_reviews DROP COLUMN IF EXISTS reply;
DROP INDEX IF EXISTS uq_vehicle_spec_owner;
