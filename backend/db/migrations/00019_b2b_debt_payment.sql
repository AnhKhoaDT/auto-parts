-- +goose Up
ALTER TABLE b2b_garages
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS garage_id UUID REFERENCES b2b_garages(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_b2b_garages_user_id ON b2b_garages(user_id);

-- Auto-link existing GARAGE users to b2b_garages when phone numbers match.
UPDATE b2b_garages g
SET user_id = u.id
FROM users u
WHERE g.user_id IS NULL
  AND UPPER(u.role) = 'GARAGE'
  AND REPLACE(COALESCE(g.phone, ''), ' ', '') = REPLACE(COALESCE(u.phone, ''), ' ', '')
  AND REPLACE(COALESCE(u.phone, ''), ' ', '') <> '';

-- +goose Down
DROP INDEX IF EXISTS idx_b2b_garages_user_id;
ALTER TABLE orders DROP COLUMN IF EXISTS garage_id;
ALTER TABLE b2b_garages DROP COLUMN IF EXISTS user_id;
