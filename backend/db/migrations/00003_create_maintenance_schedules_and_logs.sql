-- +goose Up
-- Create maintenance milestones (master schedules curated by admin/garage engineers)
-- and vehicle service logs (actual maintenance records recorded by vehicle owners)

CREATE TABLE IF NOT EXISTS maintenance_milestones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    make VARCHAR(50) NOT NULL DEFAULT 'ALL',
    model VARCHAR(50) NOT NULL DEFAULT 'ALL',
    interval_km INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    items JSONB NOT NULL DEFAULT '[]',
    recommended_parts JSONB NOT NULL DEFAULT '[]',
    is_major BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_milestones_make_model ON maintenance_milestones(make, model);
CREATE INDEX IF NOT EXISTS idx_milestones_interval ON maintenance_milestones(interval_km);

CREATE TABLE IF NOT EXISTS vehicle_service_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    user_vehicle_id VARCHAR(100) NOT NULL,
    service_date DATE NOT NULL DEFAULT CURRENT_DATE,
    mileage INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    service_items JSONB NOT NULL DEFAULT '[]',
    garage_name VARCHAR(150),
    cost BIGINT NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_logs_user ON vehicle_service_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_service_logs_vehicle ON vehicle_service_logs(user_vehicle_id);

-- Seed initial master maintenance milestones for popular models in Vietnam
INSERT INTO maintenance_milestones (make, model, interval_km, title, description, items, recommended_parts, is_major) VALUES
('Toyota', 'Vios', 5000, 'Cấp 1: Bảo dưỡng nhỏ 5.000 KM (Toyota Vios)', 'Thay dầu bôi trơn động cơ xăng 1.5L 2NR-FE và kiểm tra an toàn vận hành cơ bản.',
 '["Thay dầu nhớt động cơ 0W-20 / 5W-30 (3.3L)", "Vệ sinh lọc gió động cơ & lọc gió điều hòa cabin", "Kiểm tra áp suất lốp (2.2 bar) & siết lực ốc bánh xe (103 Nm)", "Bổ sung nước rửa kính chắn gió"]',
 '["Dầu nhớt Motul 8100 5W-30", "Lọc gió cabin Denso"]', FALSE),

('Toyota', 'Vios', 10000, 'Cấp 2: Bảo dưỡng trung bình 10.000 KM (Toyota Vios)', 'Thay cốc lọc dầu nhớt, kiểm tra độ mòn má phanh đĩa trước và đảo lốp.',
 '["Thay cốc lọc dầu nhớt động cơ chuẩn mã 90915-YZZE2", "Thay dầu nhớt động cơ mới toàn phần", "Đảo chéo lốp 4 bánh chống mòn lệch", "Vệ sinh cụm heo phanh đĩa & kiểm tra độ dày má phanh trước/sau"]',
 '["Cốc lọc nhớt Denso Japan", "Dầu nhớt Castrol Magnatec 5W-30", "Má phanh Brembo ceramic"]', FALSE),

('Toyota', 'Vios', 40000, 'Cấp 3: Bảo dưỡng trung bình lớn 40.000 KM (Toyota Vios)', 'Kỳ bảo dưỡng quan trọng: Thay dầu hộp số CVT, thay dầu phanh và lọc nhiên liệu.',
 '["Thay dầu hộp số tự động vô cấp CVT (Toyota CVT Fluid FE)", "Thay dầu phanh DOT4 tuần hoàn", "Thay lọc gió động cơ mới mã 17801-0Y040", "Thay lọc gió điều hòa than hoạt tính", "Kiểm tra hệ thống rô-tuyn càng A và thước lái"]',
 '["Dầu phanh DOT4 Bosch", "Lọc gió động cơ Denso", "Dầu hộp số CVT Aisin"]', TRUE),

('Toyota', 'Vios', 80000, 'Cấp 4: Đại tu định kỳ 80.000 KM (Toyota Vios)', 'Kỳ bảo dưỡng lớn toàn diện: Thay 4 bugi Iridium, dây curoa tổng và nước làm mát.',
 '["Thay bộ 4 bugi chân dài Iridium Denso SC16HR11", "Thay dây curoa tổng máy phát & lốc lạnh 6PK1150", "Xả và thay mới nước làm mát động cơ Super Long Life Coolant", "Vệ sinh họng ga, kim phun buồng đốt bằng dung dịch chuyên dụng"]',
 '["Bugi Iridium Denso Japan", "Dây curoa Gates USA", "Nước làm mát Prestone"]', TRUE),

('ALL', 'ALL', 5000, 'Cấp 1: Bảo dưỡng định kỳ 5.000 KM (Tiêu chuẩn chung)', 'Gói kiểm tra cơ bản định kỳ 5.000 km cho mọi dòng xe ô tô.',
 '["Thay dầu bôi trơn động cơ theo thông số nhà sản xuất", "Vệ sinh thổi bụi lọc gió động cơ và lọc gió máy lạnh", "Kiểm tra mức nước làm mát, nước rửa kính", "Đo áp suất 4 lốp xe và lốp dự phòng"]',
 '["Dầu nhớt tổng hợp 5W-30 / 5W-40", "Nước rửa kính đậm đặc"]', FALSE),

('ALL', 'ALL', 10000, 'Cấp 2: Bảo dưỡng định kỳ 10.000 KM (Tiêu chuẩn chung)', 'Gói bảo dưỡng trung bình cho xe sau mỗi 10.000 km vận hành.',
 '["Thay mới cốc lọc nhớt động cơ chính hãng", "Thay dầu nhớt bôi trơn động cơ", "Kiểm tra hệ thống phanh, má phanh trước sau", "Đảo lốp xe ô tô 4 bánh"]',
 '["Lọc nhớt OEM Denso / Bosch", "Dầu nhớt động cơ 4L"]', FALSE),

('ALL', 'ALL', 40000, 'Cấp 3: Bảo dưỡng định kỳ 40.000 KM (Tiêu chuẩn chung)', 'Kỳ bảo dưỡng lớn định kỳ hệ thống truyền động và thủy lực.',
 '["Thay dầu hộp số tự động (AT / CVT) và dầu cầu nếu có", "Thay dầu phanh thủy lực DOT3 / DOT4", "Thay lọc gió động cơ và lọc gió cabin máy lạnh", "Kiểm tra độ rơ thước lái, rô-tuyn và giảm xóc"]',
 '["Dầu phanh DOT4", "Lọc gió cabin than hoạt tính", "Cặp giảm xóc KYB"]', TRUE),

('ALL', 'ALL', 80000, 'Cấp 4: Đại tu bảo dưỡng 80.000 - 100.000 KM (Tiêu chuẩn chung)', 'Đại tu thay thế các chi tiết hao mòn tuổi thọ cao.',
 '["Thay bộ bugi đánh lửa Iridium / Platin", "Thay dây curoa cam / dây curoa phụ kiện tổng", "Thay dung dịch nước làm mát động cơ", "Bảo dưỡng máy khởi động và máy phát điện"]',
 '["Bugi Denso / NGK Iridium", "Dây curoa tổng Gates", "Má phanh trước sau"]', TRUE);

-- +goose Down
DROP TABLE IF EXISTS vehicle_service_logs;
DROP TABLE IF EXISTS maintenance_milestones;
