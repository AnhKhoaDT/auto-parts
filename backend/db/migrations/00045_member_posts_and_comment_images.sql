-- +goose Up
ALTER TABLE community_posts
    ADD COLUMN IF NOT EXISTS author_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES sellers(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}';
ALTER TABLE post_comments ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE post_comments DROP COLUMN IF EXISTS image_urls;
ALTER TABLE community_posts
    DROP COLUMN IF EXISTS image_urls,
    DROP COLUMN IF EXISTS seller_id,
    DROP COLUMN IF EXISTS author_user_id;
