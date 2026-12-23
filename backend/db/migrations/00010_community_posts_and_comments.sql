-- +goose Up
-- Community technical blog posts and moderated user comments.

CREATE TABLE IF NOT EXISTS community_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    excerpt TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    category VARCHAR(80) NOT NULL DEFAULT 'KY_THUAT',
    cover_image_url VARCHAR(500),
    video_url VARCHAR(500),
    recommended_product_ids UUID[] NOT NULL DEFAULT '{}',
    author_name VARCHAR(120) NOT NULL DEFAULT 'Kỹ Thuật Viên KV',
    views_count INT NOT NULL DEFAULT 0,
    likes_count INT NOT NULL DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_created_at ON community_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_category ON community_posts(category);

CREATE TABLE IF NOT EXISTS post_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    author_name VARCHAR(120) NOT NULL,
    author_role VARCHAR(40) NOT NULL DEFAULT 'CUSTOMER',
    content TEXT NOT NULL,
    is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON post_comments(post_id, created_at DESC);

INSERT INTO community_posts (id, title, slug, excerpt, content, category, recommended_product_ids, author_name, views_count, likes_count, is_published)
VALUES
(
    'f0000000-0000-0000-0000-000000000001',
    'Khi nào cần thay má phanh gốm Ceramic cho Toyota Vios & Corolla Cross?',
    'khi-nao-can-thay-ma-phanh-ceramic-toyota-vios',
    'Dấu hiệu nhận biết má phanh mòn, cách kiểm tra độ dày bố thắng và lý do nên nâng cấp má phanh Ceramic Denso chuẩn OEM.',
    'Hệ thống phanh là hạng mục an toàn tối quan trọng trên mọi dòng xe du lịch tại Việt Nam. Thông thường sau mỗi 35.000 - 45.000 km vận hành trong đô thị, bề dày lớp bố phanh sẽ mòn xuống dưới ngưỡng an toàn 3mm.\n\nCác dấu hiệu cảnh báo sớm:\n1. Xuất hiện tiếng rít kim loại khi rà phanh nhẹ.\n2. Chân phanh có cảm giác hụt hoặc hành trình đạp sâu hơn bình thường.\n3. Vô lăng rung nhẹ khi phanh ở tốc độ trên 60 km/h.\n\nKhuyến nghị kỹ thuật: Sử dụng má phanh hợp chất gốm Ceramic Denso mã OEM 04465-0D150 giúp tản nhiệt nhanh, không tạo bụi đen bám mâm và bảo vệ bề mặt đĩa phanh bền hơn gấp 1.5 lần.',
    'KY_THUAT',
    ARRAY['d0000000-0000-0000-0000-000000000001']::UUID[],
    'Kỹ Sư Trần Văn Hưng (KV Tech)',
    128,
    24,
    TRUE
),
(
    'f0000000-0000-0000-0000-000000000002',
    'Kinh nghiệm bảo dưỡng định kỳ xe điện VinFast VF 5 & VF 8: Những chi tiết nào vẫn phải thay?',
    'bao-duong-dinh-ky-xe-dien-vinfast-vf5-vf8',
    'Xe điện không cần thay nhớt động cơ hay bugi, nhưng hệ thống treo, phanh tái sinh, lọc gió điều hòa và dung dịch làm mát pin vẫn cần kiểm tra chuẩn xác.',
    'Nhiều chủ xe điện mới chuyển từ xe xăng sang thường nghĩ xe điện không cần bảo dưỡng định kỳ. Thực tế, xe điện có mô-men xoắn tức thời rất lớn và trọng lượng bộ pin nặng hơn xe xăng cùng phân khúc.\n\nCác hạng mục cần chú ý mỗi 12.000 - 20.000 km:\n1. Hệ thống giảm xóc, càng A & rô-tuyn gầm: Chịu tải trọng lớn của pin LFP.\n2. Lọc gió điều hòa & giàn lạnh: Giúp tối ưu tiêu hao điện năng khi chạy điều hòa mùa nóng.\n3. Dầu phanh DOT4 & má phanh: Dù có phanh tái sinh, má phanh vẫn cần vệ sinh chống kẹt piston do ít hoạt động.',
    'XE_DIEN',
    ARRAY['d0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000006']::UUID[],
    'Ban Kỹ Thuật Phụ Tùng Ô Tô KV',
    95,
    19,
    TRUE
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO post_comments (post_id, author_name, author_role, content)
VALUES
('f0000000-0000-0000-0000-000000000001', 'Gara AutoCare Tân Bình', 'GARAGE', 'Xưởng mình lắp bộ 04465-0D150 cho khách Vios chạy dịch vụ rất êm, không bị kêu cót két sau 2 vạn km.'),
('f0000000-0000-0000-0000-000000000001', 'Kỹ Thuật Viên KV', 'ADMIN', 'Cảm ơn Gara AutoCare đã tin dùng! Kho Tân Bình luôn sẵn số lượng lớn mã 04465-0D150 giao hỏa tốc 2H ạ.')
ON CONFLICT DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS post_comments;
DROP TABLE IF EXISTS community_posts;
