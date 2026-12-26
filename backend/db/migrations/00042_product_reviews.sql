-- +goose Up
CREATE TABLE IF NOT EXISTS product_reviews (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (order_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON product_reviews (product_id, created_at DESC);

-- Real numbers only: sold counts completed orders, ratings count submitted reviews.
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
    FROM product_reviews GROUP BY product_id
) r ON r.product_id = p.id;

-- +goose Down
DROP VIEW IF EXISTS product_stats;
DROP TABLE IF EXISTS product_reviews;
