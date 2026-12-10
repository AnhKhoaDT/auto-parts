-- +goose Up
-- Reset seeded fake views_count on initial sample posts and sync likes_count from real post likes.
UPDATE community_posts
SET views_count = 0
WHERE id IN (
    'f0000000-0000-0000-0000-000000000001',
    'f0000000-0000-0000-0000-000000000002'
);

UPDATE community_posts p
SET likes_count = COALESCE((
    SELECT COUNT(*)
    FROM community_post_likes l
    WHERE l.post_id = p.id
), 0);

-- +goose Down
-- Data sync only; cannot restore arbitrary pre-sync counters.
SELECT 1;
