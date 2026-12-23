-- +goose Up
ALTER TABLE community_post_likes
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_community_post_likes_post_id
  ON community_post_likes(post_id);

-- +goose Down
DROP INDEX IF EXISTS idx_community_post_likes_post_id;
ALTER TABLE community_post_likes
  DROP COLUMN IF EXISTS user_id;
