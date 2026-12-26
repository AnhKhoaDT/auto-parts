-- +goose Up
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Ensure seeded B2B partner garages have corresponding GARAGE accounts in users.
WITH seeded_accounts(code, email, full_name, phone) AS (
    VALUES
        ('KV-GAR-01', 'autocare.tanbinh@phutungotokv.vn', 'Kỹ sư Trần Văn Hưng', '0973333217'),
        ('KV-GAR-02', 'quangvu.garage@phutungotokv.vn', 'Chủ xưởng Lê Quang Vũ', '0909999112'),
        ('KV-GAR-03', 'autospa.hanoi@phutungotokv.vn', 'Kỹ thuật trưởng Hoàng Minh Tuấn', '0918888920'),
        ('KV-GAR-04', 'carpro.saigon@phutungotokv.vn', 'Đại diện Nguyễn Quốc Bảo', '0937777554')
)
INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at, updated_at)
SELECT
    gen_random_uuid(),
    s.email,
    -- Random so no shared password ships with the repo; admins set one via password reset.
    crypt(gen_random_uuid()::text, gen_salt('bf', 12)),
    s.full_name,
    s.phone,
    'GARAGE',
    TRUE,
    NOW(),
    NOW()
FROM seeded_accounts s
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE LOWER(u.email) = LOWER(s.email));

UPDATE b2b_garages g
SET user_id = u.id, updated_at = NOW()
FROM users u
WHERE g.user_id IS NULL
  AND (
    (g.code = 'KV-GAR-01' AND u.email = 'autocare.tanbinh@phutungotokv.vn') OR
    (g.code = 'KV-GAR-02' AND u.email = 'quangvu.garage@phutungotokv.vn') OR
    (g.code = 'KV-GAR-03' AND u.email = 'autospa.hanoi@phutungotokv.vn') OR
    (g.code = 'KV-GAR-04' AND u.email = 'carpro.saigon@phutungotokv.vn')
  );

-- +goose Down
UPDATE b2b_garages
SET user_id = NULL
WHERE code IN ('KV-GAR-01', 'KV-GAR-02', 'KV-GAR-03', 'KV-GAR-04');
