-- +goose Up
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_sku_key;
ALTER TABLE products ADD CONSTRAINT products_seller_sku_key UNIQUE (seller_id, sku);

-- +goose Down
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_seller_sku_key;
ALTER TABLE products ADD CONSTRAINT products_sku_key UNIQUE (sku);
