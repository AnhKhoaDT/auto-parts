-- +goose Up
-- Persists admin operational notifications in PostgreSQL and adds media columns for R2.

CREATE TABLE IF NOT EXISTS admin_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type VARCHAR(50) NOT NULL DEFAULT 'system',
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    link_tab VARCHAR(50) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at ON admin_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_is_read ON admin_notifications(is_read);

INSERT INTO admin_notifications (id, type, title, message, is_read, link_tab, created_at) VALUES
('e0000000-0000-0000-0000-000000000001', 'order', 'Đơn hàng mới KV-2026-9812 cần đối soát số VIN', 'Gara AutoCare đặt bộ má phanh trước Denso cho Toyota Vios 2021 (VIN: RL4BA12E0J1234567).', FALSE, 'orders', NOW() - INTERVAL '15 minutes'),
('e0000000-0000-0000-0000-000000000002', 'inventory', 'Cảnh báo tồn kho: Lọc gió động cơ Bosch High-Flow', 'Số lượng tồn kho thực tế đang ở mức thấp, cần kiểm tra và nhập bổ sung.', FALSE, 'inventory', NOW() - INTERVAL '45 minutes'),
('e0000000-0000-0000-0000-000000000003', 'b2b', 'Yêu cầu cấp hạn mức công nợ từ Gara Auto Spa Hà Nội', 'Gara gửi hồ sơ đăng ký mạng lưới B2B và xin hạn mức công nợ ban đầu 50 triệu đồng.', FALSE, 'b2b', NOW() - INTERVAL '2 hours'),
('e0000000-0000-0000-0000-000000000004', 'maintenance', 'Lịch nhắc bảo dưỡng định kỳ: Toyota Fortuner 2.4L Diesel', 'Khách hàng sắp đến mốc bảo dưỡng cấp lớn 40.000 km.', TRUE, 'vehicles', NOW() - INTERVAL '6 hours'),
('e0000000-0000-0000-0000-000000000005', 'system', 'Đã cập nhật cấu hình website & chân trang', 'Hotline và 4 trụ cột cam kết dịch vụ đã được cập nhật thành công lên hệ thống.', TRUE, 'settings', NOW() - INTERVAL '12 hours')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE products ADD COLUMN IF NOT EXISTS video_url VARCHAR(500);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);

-- +goose Down
DROP TABLE IF EXISTS admin_notifications;
