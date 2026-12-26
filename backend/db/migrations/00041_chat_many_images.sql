-- +goose Up
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}';
UPDATE support_messages SET image_urls = ARRAY[image_url] WHERE image_url <> '';
ALTER TABLE support_messages DROP COLUMN IF EXISTS image_url;

-- The platform shop has no account of its own, so its threads belong to Admin support.
INSERT INTO support_conversations (user_id, conversation_type, seller_id)
SELECT c.user_id, 'ADMIN', NULL FROM support_conversations c
JOIN sellers s ON s.id = c.seller_id AND s.is_platform_owned
ON CONFLICT (user_id) WHERE conversation_type = 'ADMIN' DO NOTHING;

UPDATE support_messages m SET conversation_id = a.id
FROM support_conversations c
JOIN sellers s ON s.id = c.seller_id AND s.is_platform_owned
JOIN support_conversations a ON a.user_id = c.user_id AND a.conversation_type = 'ADMIN'
WHERE m.conversation_id = c.id;

UPDATE support_conversations a
SET last_message_at = c.last_message_at,
    last_message_preview = c.last_message_preview,
    unread_admin_count = a.unread_admin_count + c.unread_seller_count,
    unread_user_count = a.unread_user_count + c.unread_user_count
FROM support_conversations c
JOIN sellers s ON s.id = c.seller_id AND s.is_platform_owned
WHERE a.user_id = c.user_id AND a.conversation_type = 'ADMIN' AND c.last_message_at > a.last_message_at;

DELETE FROM support_conversations c USING sellers s WHERE s.id = c.seller_id AND s.is_platform_owned;

-- +goose Down
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '';
UPDATE support_messages SET image_url = image_urls[1] WHERE cardinality(image_urls) > 0;
ALTER TABLE support_messages DROP COLUMN IF EXISTS image_urls;
