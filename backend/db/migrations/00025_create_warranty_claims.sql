-- +goose Up
CREATE TABLE IF NOT EXISTS warranty_claims (
    id UUID PRIMARY KEY,
    rma_code VARCHAR(32) UNIQUE NOT NULL,
    warranty_id UUID NOT NULL REFERENCES warranties(id) ON DELETE CASCADE,
    warranty_code VARCHAR(32) NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL',
    defect_group VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    media_urls TEXT[] NOT NULL DEFAULT '{}',
    return_method VARCHAR(32) NOT NULL DEFAULT 'SELF_SHIP',
    inbound_tracking_code VARCHAR(64) NOT NULL DEFAULT '',
    outbound_tracking_code VARCHAR(64) NOT NULL DEFAULT '',
    quote_amount BIGINT NOT NULL DEFAULT 0,
    quote_note TEXT NOT NULL DEFAULT '',
    resolution_type VARCHAR(32) NOT NULL DEFAULT '',
    replacement_serial VARCHAR(64) NOT NULL DEFAULT '',
    reject_reason TEXT NOT NULL DEFAULT '',
    admin_note TEXT NOT NULL DEFAULT '',
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warranty_claims_user_id ON warranty_claims(user_id);
CREATE INDEX IF NOT EXISTS idx_warranty_claims_status ON warranty_claims(status);
CREATE INDEX IF NOT EXISTS idx_warranty_claims_created_at ON warranty_claims(created_at DESC);

-- Prevent duplicate open RMA tickets for the same warranty sticker.
CREATE UNIQUE INDEX IF NOT EXISTS uq_warranty_claims_open_warranty
    ON warranty_claims(warranty_id)
    WHERE status NOT IN ('COMPLETED', 'REJECTED', 'CANCELLED');

-- +goose Down
DROP TABLE IF EXISTS warranty_claims;
