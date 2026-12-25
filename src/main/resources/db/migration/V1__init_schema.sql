-- 1. Clients (Dashboard users / API tenants)
CREATE TABLE clients (
                         id              UUID PRIMARY KEY,
                         name            VARCHAR(150) NOT NULL,
                         email           VARCHAR(255) NOT NULL UNIQUE,
                         password_hash   VARCHAR(255) NOT NULL,
                         api_key_hash    VARCHAR(64)  NOT NULL UNIQUE,
                         api_key_prefix  VARCHAR(20)  NOT NULL,
                         created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. Registered Webhook URLs
CREATE TABLE webhook_endpoints (
                                   id                    UUID PRIMARY KEY,
                                   client_id             UUID          NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
                                   url                   VARCHAR(2048) NOT NULL,
                                   secret                VARCHAR(255)  NOT NULL,
                                   status                VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                                       CHECK (status IN ('ACTIVE', 'DISABLED')),
                                   consecutive_failures  INT           NOT NULL DEFAULT 0,
                                   created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
                                   updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 3. Event Types each Endpoint subscribes to
CREATE TABLE endpoint_subscriptions (
                                        id          UUID PRIMARY KEY,
                                        endpoint_id UUID         NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
                                        event_type  VARCHAR(100) NOT NULL,
                                        CONSTRAINT uq_endpoint_event_type UNIQUE (endpoint_id, event_type)
);

-- 4. Incoming Events (immutable facts)
CREATE TABLE events (
                        id              UUID PRIMARY KEY,
                        client_id       UUID         NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
                        idempotency_key VARCHAR(255) NOT NULL,
                        event_type      VARCHAR(100) NOT NULL,
                        payload         JSONB        NOT NULL,
                        created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
                        CONSTRAINT uq_client_idempotency_key UNIQUE (client_id, idempotency_key)
);

-- 5. Delivery Jobs (1 row per matching Event + Endpoint)
CREATE TABLE deliveries (
                            id            UUID PRIMARY KEY,
                            event_id      UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                            endpoint_id   UUID        NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
                            status        VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                                CHECK (status IN ('PENDING', 'IN_PROGRESS', 'SUCCESS', 'RETRYING', 'DEAD')),
                            attempt_count INT         NOT NULL DEFAULT 0,
                            max_attempts  INT         NOT NULL DEFAULT 5,
                            next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            locked_at     TIMESTAMPTZ,
                            created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Append-only Audit Log of every HTTP attempt
CREATE TABLE delivery_attempts (
                                   id             UUID PRIMARY KEY,
                                   delivery_id    UUID        NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
                                   attempt_number INT         NOT NULL,
                                   http_status    INT,
                                   response_body  TEXT,
                                   error_message  TEXT,
                                   latency_ms     BIGINT      NOT NULL,
                                   attempted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ========================
-- INDEXES (For Fast Queries)
-- ========================

CREATE INDEX idx_endpoints_client_id
    ON webhook_endpoints (client_id);

CREATE INDEX idx_subscriptions_event_type
    ON endpoint_subscriptions (event_type);

CREATE INDEX idx_events_client_created
    ON events (client_id, created_at DESC);

-- Partial index: ONLY indexes jobs waiting to be sent (stays tiny & fast forever!)
CREATE INDEX idx_deliveries_due
    ON deliveries (next_retry_at)
    WHERE status IN ('PENDING', 'RETRYING');

-- Partial index: ONLY indexes in-flight jobs (for fast crash-recovery sweeps)
CREATE INDEX idx_deliveries_stuck
    ON deliveries (locked_at)
    WHERE status = 'IN_PROGRESS';

CREATE INDEX idx_deliveries_endpoint_status
    ON deliveries (endpoint_id, status);

CREATE INDEX idx_attempts_delivery_id
    ON delivery_attempts (delivery_id, attempt_number);