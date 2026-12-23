-- +goose Up
CREATE TABLE IF NOT EXISTS warranty_claim_history (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id    UUID        NOT NULL REFERENCES warranty_claims(id) ON DELETE CASCADE,
    status      VARCHAR(32) NOT NULL,
    note        TEXT        NOT NULL DEFAULT '',
    actor       VARCHAR(16) NOT NULL DEFAULT 'SYSTEM', -- USER | ADMIN | SYSTEM
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_claim_history_claim_id ON warranty_claim_history(claim_id);

-- +goose Down
DROP TABLE IF EXISTS warranty_claim_history;
