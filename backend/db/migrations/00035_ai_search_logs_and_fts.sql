-- +goose Up
-- Enable unaccent and pg_trgm for fast accent-insensitive search, plus ai_search_logs table.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_oem_trgm ON products USING gin (oem_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_sku_trgm ON products USING gin (sku gin_trgm_ops);

CREATE TABLE IF NOT EXISTS ai_search_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ip_hash VARCHAR(64) NOT NULL DEFAULT '',
    query TEXT NOT NULL,
    selected_product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    model VARCHAR(64) NOT NULL DEFAULT '',
    prompt_tokens INT NOT NULL DEFAULT 0,
    cached_tokens INT NOT NULL DEFAULT 0,
    output_tokens INT NOT NULL DEFAULT 0,
    cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
    latency_ms INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_search_logs_created ON ai_search_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_search_logs_user ON ai_search_logs(user_id);

-- +goose Down
DROP TABLE IF EXISTS ai_search_logs;
DROP INDEX IF EXISTS idx_products_sku_trgm;
DROP INDEX IF EXISTS idx_products_oem_trgm;
DROP INDEX IF EXISTS idx_products_name_trgm;
