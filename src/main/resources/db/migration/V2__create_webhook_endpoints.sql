CREATE TABLE webhook_endpoints (
                                   id          UUID PRIMARY KEY,
                                   user_id     UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                                   url         VARCHAR(2048) NOT NULL,
                                   secret      VARCHAR(255)  NOT NULL,
                                   description VARCHAR(255),
                                   status      VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE'
                                       CHECK (status IN ('ACTIVE', 'DISABLED')),
                                   created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
                                   updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhook_endpoints_user_id ON webhook_endpoints (user_id);

CREATE TABLE endpoint_subscriptions (
                                        id          UUID PRIMARY KEY,
                                        endpoint_id UUID         NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
                                        event_type  VARCHAR(100) NOT NULL,
                                        UNIQUE (endpoint_id, event_type)
);