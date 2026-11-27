-- +goose Up
ALTER TABLE post_comments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES post_comments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS community_comment_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id UUID NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  visitor_key VARCHAR(128) NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(comment_id, visitor_key)
);

CREATE INDEX IF NOT EXISTS idx_post_comments_parent_id ON post_comments(parent_id);
CREATE INDEX IF NOT EXISTS idx_community_comment_likes_comment_id ON community_comment_likes(comment_id);

-- +goose Down
DROP INDEX IF EXISTS idx_community_comment_likes_comment_id;
DROP INDEX IF EXISTS idx_post_comments_parent_id;
DROP TABLE IF EXISTS community_comment_likes;
ALTER TABLE post_comments
  DROP COLUMN IF EXISTS likes_count,
  DROP COLUMN IF EXISTS parent_id;
