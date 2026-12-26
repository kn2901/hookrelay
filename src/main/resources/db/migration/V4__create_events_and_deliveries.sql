-- Speeds up lookups: "find all endpoints subscribed to payment.success"
CREATE INDEX idx_endpoint_subscriptions_event_type
    ON endpoint_subscriptions (event_type);

CREATE TABLE events (
                        id              UUID PRIMARY KEY,
                        user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        idempotency_key VARCHAR(255) NOT NULL,
                        event_type      VARCHAR(100) NOT NULL,
                        payload         TEXT         NOT NULL,
                        created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
                        UNIQUE (user_id, idempotency_key)
);

CREATE INDEX idx_events_user_created ON events (user_id, created_at DESC);

CREATE TABLE deliveries (
                            id            UUID PRIMARY KEY,
                            event_id      UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                            endpoint_id   UUID        NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
                            status        VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                                CHECK (status IN ('PENDING', 'IN_PROGRESS', 'SUCCESS', 'RETRYING', 'DEAD')),
                            attempt_count INT         NOT NULL DEFAULT 0,
                            max_attempts  INT         NOT NULL DEFAULT 5,
                            next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            UNIQUE (event_id, endpoint_id)
);

CREATE INDEX idx_deliveries_event_id ON deliveries (event_id);