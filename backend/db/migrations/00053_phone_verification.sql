-- +goose Up
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone_verified_number VARCHAR(16),
    ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;

-- Only hashes are kept, so the send caps survive without storing numbers.
CREATE TABLE IF NOT EXISTS phone_verification_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    phone_hash VARCHAR(64) NOT NULL,
    code_hash VARCHAR(64) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_phone_codes_user ON phone_verification_codes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_phone_codes_phone ON phone_verification_codes(phone_hash, created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS phone_verification_codes;
ALTER TABLE users
    DROP COLUMN IF EXISTS phone_verified_number,
    DROP COLUMN IF EXISTS phone_verified_at;
