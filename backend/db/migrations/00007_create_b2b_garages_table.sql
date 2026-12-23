-- +goose Up
CREATE TABLE IF NOT EXISTS b2b_garages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    manager_name VARCHAR(128) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    address TEXT NOT NULL,
    tier VARCHAR(32) NOT NULL DEFAULT 'GOLD',
    discount_percent INT NOT NULL DEFAULT 15,
    credit_limit BIGINT NOT NULL DEFAULT 50000000,
    current_debt BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_b2b_garages_status ON b2b_garages(status);
CREATE INDEX IF NOT EXISTS idx_b2b_garages_phone ON b2b_garages(phone);

INSERT INTO b2b_garages (code, name, manager_name, phone, address, tier, discount_percent, credit_limit, current_debt, status)
VALUES
('KV-GAR-01', 'Gara AutoCare Tân Bình', 'Kỹ sư Trần Văn Hưng', '097 3333 217', '120 Trường Chinh, P.12, Q. Tân Bình, TP.HCM', 'GOLD', 18, 50000000, 14400000, 'ACTIVE'),
('KV-GAR-02', 'Garage Ô Tô Quang Vũ', 'Chủ xưởng Lê Quang Vũ', '090 9999 112', '235 Quốc Lộ 13, P. Hiệp Bình Chánh, TP. Thủ Đức', 'VIP', 22, 100000000, 38500000, 'ACTIVE'),
('KV-GAR-03', 'Xưởng Dịch Vụ Auto Spa Hà Nội', 'Kỹ thuật trưởng Hoàng Minh Tuấn', '091 8888 920', '88 Tam Trinh, Q. Hoàng Mai, Hà Nội', 'SILVER', 12, 30000000, 8200000, 'ACTIVE'),
('KV-GAR-04', 'Trung Tâm Chăm Sóc Xe CarPro Sài Gòn', 'Đại diện Nguyễn Quốc Bảo', '093 7777 554', '467 An Dương Vương, P. Chợ Quán, Q.5, TP.HCM', 'GOLD', 15, 60000000, 21000000, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS b2b_garages;
