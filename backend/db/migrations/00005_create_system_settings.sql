-- +goose Up
CREATE TABLE IF NOT EXISTS system_settings (
    id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
    hotline VARCHAR(50) NOT NULL DEFAULT '097 3333 217',
    zalo VARCHAR(50) NOT NULL DEFAULT '097 3333 217',
    working_hours VARCHAR(100) NOT NULL DEFAULT 'T2 - T7: 8:00 - 17:30',
    announcement VARCHAR(255) NOT NULL DEFAULT '100% Phụ tùng chính hãng & OEM chuẩn mã',
    headquarters_address TEXT NOT NULL DEFAULT '467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh',
    warehouse_address TEXT NOT NULL DEFAULT 'Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội',
    copyright_text TEXT NOT NULL DEFAULT '© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.',
    value_props JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed initial website & footer configuration
INSERT INTO system_settings (
    id,
    hotline,
    zalo,
    working_hours,
    announcement,
    headquarters_address,
    warehouse_address,
    copyright_text,
    value_props
) VALUES (
    'default',
    '097 3333 217',
    '097 3333 217',
    'T2 - T7: 8:00 - 17:30',
    '100% Phụ tùng chính hãng & OEM chuẩn mã',
    '467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh',
    'Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội',
    '© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.',
    '[
        {"id": "vp1", "title": "Chuẩn mã lắp vừa 100%", "description": "Đối soát chéo dữ liệu EPC hãng trước khi giao", "icon": "ShieldCheck"},
        {"id": "vp2", "title": "Giao hỏa tốc 2H", "description": "Hỗ trợ gara nhận hàng nhanh kịp tiến độ sửa xe", "icon": "Zap"},
        {"id": "vp3", "title": "Bảo hành QR điện tử", "description": "Kích hoạt bằng mã QR dán trên từng chi tiết", "icon": "CheckCircle2"},
        {"id": "vp4", "title": "Đổi trả 7 ngày", "description": "Đổi mới lập tức nếu có bất kỳ sai lệch kích thước", "icon": "Clock"}
    ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- Seed 2 additional marketing banners for carousel slider
INSERT INTO marketing_banners (badge, title, subtitle, link_url, is_active, display_order)
VALUES 
(
    'Ưu đãi Gara & Xưởng sửa chữa toàn quốc',
    'Bảng Giá Sỉ Phụ Tùng OEM & Chiết Khấu Công Nợ',
    'Giao hỏa tốc nội thành 2H, cam kết nguồn hàng Denso, Bosch, Brembo, Aisin chính ngạch đầy đủ VAT.',
    '/phu-tung',
    TRUE,
    2
),
(
    'Giải pháp số hóa tra cứu EPC theo số khung',
    'Bảo Hành Điện Tử Kích Hoạt Bằng Tem Mã QR',
    'Quản lý lịch sử thay thế và sổ tay bảo dưỡng tự động cho từng dòng xe trong garage cá nhân.',
    '/bao-hanh',
    TRUE,
    3
)
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS system_settings;
