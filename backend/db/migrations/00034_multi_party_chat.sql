-- +goose Up
-- Upgrade support_conversations for multi-party chat (1 ADMIN thread + 1 thread per SELLER per customer).

ALTER TABLE support_conversations
    DROP CONSTRAINT IF EXISTS support_conversations_user_id_key;

ALTER TABLE support_conversations
    ADD COLUMN IF NOT EXISTS conversation_type VARCHAR(16) NOT NULL DEFAULT 'ADMIN',
    ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES sellers(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS unread_seller_count INT NOT NULL DEFAULT 0;

ALTER TABLE support_conversations
    DROP CONSTRAINT IF EXISTS chk_conv_type;

ALTER TABLE support_conversations
    ADD CONSTRAINT chk_conv_type CHECK (
        (conversation_type = 'ADMIN' AND seller_id IS NULL)
        OR (conversation_type = 'SELLER' AND seller_id IS NOT NULL)
    );

-- Existing rows remain ADMIN conversations with seller_id = NULL.
CREATE UNIQUE INDEX IF NOT EXISTS uq_conv_user_admin
    ON support_conversations (user_id)
    WHERE conversation_type = 'ADMIN';

CREATE UNIQUE INDEX IF NOT EXISTS uq_conv_user_seller
    ON support_conversations (user_id, seller_id)
    WHERE conversation_type = 'SELLER';

CREATE INDEX IF NOT EXISTS idx_support_conv_seller
    ON support_conversations (seller_id, last_message_at DESC)
    WHERE seller_id IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS idx_support_conv_seller;
DROP INDEX IF EXISTS uq_conv_user_seller;
DROP INDEX IF EXISTS uq_conv_user_admin;

ALTER TABLE support_conversations
    DROP CONSTRAINT IF EXISTS chk_conv_type;

ALTER TABLE support_conversations
    DROP COLUMN IF EXISTS unread_seller_count,
    DROP COLUMN IF EXISTS seller_id,
    DROP COLUMN IF EXISTS conversation_type;
