CREATE TABLE IF NOT EXISTS decision_log (
    id BIGSERIAL PRIMARY KEY,
    request_id UUID,
    actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id TEXT NOT NULL,
    outcome VARCHAR(20) NOT NULL CHECK (outcome IN ('COMMITTED', 'REJECTED')),
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_decision_log_entity
    ON decision_log(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decision_log_actor
    ON decision_log(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS cache_invalidation_outbox (
    id BIGSERIAL PRIMARY KEY,
    event_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_cache_invalidation_pending
    ON cache_invalidation_outbox(id)
    WHERE processed_at IS NULL;
