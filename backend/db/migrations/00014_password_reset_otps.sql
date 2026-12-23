-- +goose Up
CREATE TABLE IF NOT EXISTS password_reset_otps (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(128) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    delivery_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    delivery_error TEXT,
    attempts INT NOT NULL DEFAULT 0,
    issued_by VARCHAR(50) NOT NULL DEFAULT 'USER',
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email_created
    ON password_reset_otps (email, created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS password_reset_otps;
