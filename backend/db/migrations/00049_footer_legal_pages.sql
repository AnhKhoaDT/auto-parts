-- +goose Up
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS legal_links JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS legal_info JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Return window already advertised on the site; editable in admin.
UPDATE system_settings SET legal_info = '{"return_window":"7 ngày"}'::jsonb WHERE legal_info = '{}'::jsonb;

UPDATE system_settings SET legal_links = '[
  {"title":"Thông tin doanh nghiệp","url":"/chinh-sach/thong-tin-cong-ty"},
  {"title":"Quy chế hoạt động","url":"/chinh-sach/dieu-khoan"},
  {"title":"Chính sách bảo mật","url":"/chinh-sach/bao-mat"},
  {"title":"Chính sách thanh toán","url":"/chinh-sach/thanh-toan"},
  {"title":"Giải quyết khiếu nại","url":"/chinh-sach/khieu-nai"},
  {"title":"Quy định dành cho người bán","url":"/chinh-sach/quy-che-nguoi-ban"}
]'::jsonb WHERE legal_links = '[]'::jsonb;

-- Point seeded "#" links at real pages; links the admin already changed are kept.
WITH pages(title, url) AS (VALUES
  ('Hướng dẫn tra 17 ký tự số khung VIN', '/chinh-sach/tra-cuu-vin'),
  ('Chính sách đổi trả trong 7 ngày', '/chinh-sach/doi-tra'),
  ('Chính sách giao hỏa tốc 2H cho Gara', '/chinh-sach/giao-hang'),
  ('Giới thiệu giải pháp số hóa phụ tùng', '/chinh-sach/gioi-thieu'),
  ('Cam kết phân cấp chuẩn OEM 100%', '/chinh-sach/cam-ket-chat-luong'),
  ('Mạng lưới Gara đối tác toàn quốc', '/chinh-sach/gara-doi-tac'),
  ('Tuyển dụng kỹ sư phụ tùng', '/chinh-sach/tuyen-dung'))
UPDATE system_settings s SET
  customer_support_links = (SELECT COALESCE(jsonb_agg(CASE WHEN t.e->>'url' = '#' AND p.url IS NOT NULL
      THEN jsonb_set(t.e, '{url}', to_jsonb(p.url)) ELSE t.e END ORDER BY t.n), '[]'::jsonb)
    FROM jsonb_array_elements(s.customer_support_links) WITH ORDINALITY AS t(e, n) LEFT JOIN pages p ON p.title = t.e->>'title'),
  about_links = (SELECT COALESCE(jsonb_agg(CASE WHEN t.e->>'url' = '#' AND p.url IS NOT NULL
      THEN jsonb_set(t.e, '{url}', to_jsonb(p.url)) ELSE t.e END ORDER BY t.n), '[]'::jsonb)
    FROM jsonb_array_elements(s.about_links) WITH ORDINALITY AS t(e, n) LEFT JOIN pages p ON p.title = t.e->>'title');

-- The system has no card payment; replace the seeded claim only if untouched.
UPDATE system_settings SET payment_methods = '["VietQR","COD"]'::jsonb
  WHERE payment_methods = '["VietQR","COD","Visa / Master"]'::jsonb;
UPDATE system_settings SET payment_desc = 'Thanh toán chuyển khoản VietQR, COD khi nhận hàng hoặc ghi công nợ cho Gara đối tác.'
  WHERE payment_desc = 'Hỗ trợ chuyển khoản VietQR, COD nhận hàng kiểm tra, thẻ tín dụng & bảo lãnh công nợ Gara.';

-- +goose Down
ALTER TABLE system_settings DROP COLUMN IF EXISTS legal_links;
ALTER TABLE system_settings DROP COLUMN IF EXISTS legal_info;
