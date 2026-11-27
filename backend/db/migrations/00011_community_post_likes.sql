-- +goose Up
CREATE TABLE IF NOT EXISTS community_post_likes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    visitor_key VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_community_post_likes UNIQUE (post_id, visitor_key)
);

CREATE INDEX IF NOT EXISTS idx_community_post_likes_visitor ON community_post_likes (visitor_key);

UPDATE community_posts
SET content = REPLACE(content, '\n', E'\n')
WHERE content LIKE '%\n%';

-- +goose Down
DROP TABLE IF EXISTS community_post_likes;
