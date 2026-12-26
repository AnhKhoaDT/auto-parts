-- +goose Up
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(12) NOT NULL DEFAULT 'APPROVED'
    CHECK (moderation_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_products_moderation ON products (moderation_status) WHERE moderation_status <> 'APPROVED';

ALTER TABLE sellers
  ADD COLUMN IF NOT EXISTS legal_type VARCHAR(12) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_name VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_id_number VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_tax_code VARCHAR(14) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS legal_address VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(12) NOT NULL DEFAULT 'UNSUBMITTED'
    CHECK (verification_status IN ('UNSUBMITTED', 'PENDING', 'VERIFIED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS verification_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS commission_hold_rate NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS commission_hold_until TIMESTAMPTZ;

ALTER TABLE platform_fee_settings
  ADD COLUMN IF NOT EXISTS require_seller_verification BOOLEAN NOT NULL DEFAULT TRUE;

-- The app adds these at runtime; a database it never ran against does not have them yet.
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS warranty_policies JSONB NOT NULL DEFAULT '["1 đổi 1 ngay lập tức trong 7 ngày nếu phụ tùng có lỗi kỹ thuật từ nhà sản xuất","Bảo hành điện tử minh bạch theo số serial và tem QR, không cần giữ lại vỏ hộp hay giấy tờ","Hỗ trợ kiểm tra kỹ thuật tại Gara đối tác","Bảo hành đúng thông số tải và điều kiện vận hành chuẩn của hãng xe"]'::jsonb;
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS feature_flags JSONB NOT NULL DEFAULT '{"b2b_garage": true, "b2b_fast_quote": true}'::jsonb;

-- Drop unprovable claims, only where the seeded text is still unchanged.
UPDATE system_settings SET warranty_policies = (
  SELECT COALESCE(jsonb_agg(CASE WHEN e = 'Hỗ trợ kiểm tra kỹ thuật miễn phí tại hơn 150 Gara đối tác trên toàn quốc'
      THEN 'Hỗ trợ kiểm tra kỹ thuật tại Gara đối tác' ELSE e END ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements_text(warranty_policies) WITH ORDINALITY AS t(e, n));

UPDATE system_settings SET value_props = (
  SELECT COALESCE(jsonb_agg(CASE
      WHEN e->>'title' = 'Giao hỏa tốc 2H' AND e->>'description' = 'Hỗ trợ gara nhận hàng nhanh kịp tiến độ sửa xe'
      THEN e || '{"title":"Giao hỏa tốc nội thành","description":"Dự kiến khoảng 2 giờ, chỉ tại nội thành TP.HCM và Hà Nội"}'::jsonb
      ELSE e END ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(value_props) WITH ORDINALITY AS t(e, n));

UPDATE system_settings SET customer_support_links = (
  SELECT COALESCE(jsonb_agg(CASE WHEN e->>'title' = 'Chính sách giao hỏa tốc 2H cho Gara'
      THEN jsonb_set(e, '{title}', '"Chính sách giao hàng"') ELSE e END ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(customer_support_links) WITH ORDINALITY AS t(e, n));

-- +goose Down
ALTER TABLE platform_fee_settings DROP COLUMN IF EXISTS require_seller_verification;
ALTER TABLE sellers
  DROP COLUMN IF EXISTS legal_type, DROP COLUMN IF EXISTS legal_name, DROP COLUMN IF EXISTS legal_id_number,
  DROP COLUMN IF EXISTS legal_tax_code, DROP COLUMN IF EXISTS legal_address, DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS verification_reason, DROP COLUMN IF EXISTS status_reason,
  DROP COLUMN IF EXISTS commission_hold_rate, DROP COLUMN IF EXISTS commission_hold_until;
ALTER TABLE products DROP COLUMN IF EXISTS moderation_status, DROP COLUMN IF EXISTS moderation_reason;
