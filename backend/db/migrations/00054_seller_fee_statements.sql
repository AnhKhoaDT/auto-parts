-- +goose Up
ALTER TABLE platform_fee_settings ADD COLUMN IF NOT EXISTS free_trial_days INT NOT NULL DEFAULT 0 CHECK (free_trial_days BETWEEN 0 AND 3650);

CREATE TABLE IF NOT EXISTS seller_fee_statements (
    id           UUID PRIMARY KEY,
    seller_id    UUID NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
    month_key    VARCHAR(7) NOT NULL CHECK (month_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    order_count  INT NOT NULL DEFAULT 0,
    gross_amount BIGINT NOT NULL DEFAULT 0,
    commission   BIGINT NOT NULL DEFAULT 0,
    monthly_fee  BIGINT NOT NULL DEFAULT 0,
    status       VARCHAR(8) NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PAID')),
    paid_at      TIMESTAMPTZ,
    confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (seller_id, month_key)
);
ALTER TABLE seller_fee_statements ENABLE ROW LEVEL SECURITY;

-- +goose Down
DROP TABLE IF EXISTS seller_fee_statements;
ALTER TABLE platform_fee_settings DROP COLUMN IF EXISTS free_trial_days;
