CREATE TABLE users (
                       id            UUID PRIMARY KEY,
                       email         VARCHAR(255) NOT NULL UNIQUE,
                       password_hash VARCHAR(255) NOT NULL,
                       api_key       VARCHAR(255) NOT NULL UNIQUE,
                       created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);