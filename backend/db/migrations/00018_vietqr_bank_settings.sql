-- +goose Up
ALTER TABLE system_settings
    ADD COLUMN IF NOT EXISTS bank_code VARCHAR(32) NOT NULL DEFAULT 'ICB',
    ADD COLUMN IF NOT EXISTS bank_name VARCHAR(150) NOT NULL DEFAULT 'VietinBank (Ngân hàng Công Thương Việt Nam)',
    ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(64) NOT NULL DEFAULT '102876693333',
    ADD COLUMN IF NOT EXISTS bank_account_name VARCHAR(150) NOT NULL DEFAULT 'CONG TY TNHH PHU TUNG O TO KV';

-- +goose Down
ALTER TABLE system_settings
    DROP COLUMN IF EXISTS bank_account_name,
    DROP COLUMN IF EXISTS bank_account_number,
    DROP COLUMN IF EXISTS bank_name,
    DROP COLUMN IF EXISTS bank_code;
