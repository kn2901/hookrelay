-- 1. Track when a worker claimed a delivery (for crash recovery)
ALTER TABLE deliveries
    ADD COLUMN locked_at TIMESTAMPTZ;

-- 2. Partial index: ONLY indexes PENDING/RETRYING rows (ignores millions of SUCCESS/DEAD rows)
CREATE INDEX idx_deliveries_due
    ON deliveries (next_retry_at)
    WHERE status IN ('PENDING', 'RETRYING');

-- 3. Partial index: ONLY indexes currently IN_PROGRESS rows (for crash recovery sweeper)
CREATE INDEX idx_deliveries_stuck
    ON deliveries (locked_at)
    WHERE status = 'IN_PROGRESS';

-- 4. Track consecutive dead deliveries per endpoint (for automatic circuit breaker)
ALTER TABLE webhook_endpoints
    ADD COLUMN consecutive_failures INT NOT NULL DEFAULT 0;

-- 5. Full audit log of every individual HTTP attempt
CREATE TABLE delivery_attempts (
                                   id               UUID PRIMARY KEY,
                                   delivery_id      UUID        NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
                                   attempt_number   INT         NOT NULL,
                                   http_status_code INT,
                                   response_body    TEXT,
                                   error_message    TEXT,
                                   latency_ms       BIGINT      NOT NULL,
                                   attempted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_delivery_attempts_delivery_id
    ON delivery_attempts (delivery_id, attempt_number ASC);