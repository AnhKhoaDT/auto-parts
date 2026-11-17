-- +goose Up
CREATE TABLE IF NOT EXISTS marketing_banners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    badge VARCHAR(100) NOT NULL DEFAULT '',
    title VARCHAR(255) NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    link_url VARCHAR(255) NOT NULL DEFAULT '',
    image_url VARCHAR(255) NOT NULL DEFAULT '',
    gradient_style VARCHAR(100) NOT NULL DEFAULT 'from-slate-900 via-slate-800 to-sky-950',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_banners_active_order ON marketing_banners(is_active, display_order ASC);

-- Seed default editorial banner
INSERT INTO marketing_banners (badge, title, subtitle, link_url, is_active, display_order)
VALUES (
    '100% Phụ tùng chuẩn mã OEM & Bảo hành điện tử',
    'Tra Cứu Phụ Tùng Theo Số VIN & Mã Kỹ Thuật',
    'Tìm kiếm chính xác linh kiện xe hơi theo Hãng, Dòng xe, Mã phụ tùng gốc hoặc quét camera số khung.',
    '/phu-tung',
    TRUE,
    1
)
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS marketing_banners;
