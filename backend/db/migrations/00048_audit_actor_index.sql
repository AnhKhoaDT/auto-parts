-- +goose Up
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON audit_logs(actor_id, created_at DESC);

-- +goose Down
DROP INDEX IF EXISTS idx_audit_logs_actor_created;
