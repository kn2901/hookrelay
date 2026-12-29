# HookRelay — Webhook Delivery & Management Platform

A full-stack, multi-tenant **Webhook Delivery and Management Platform** built with **Java 21, Spring Boot, PostgreSQL, Flyway, and React (Vite + Tailwind CSS)**.

**Live App:** [https://hookrelay-plum.vercel.app](https://hookrelay-plum.vercel.app)

---

## What It Solves

Sending webhooks directly inside synchronous application APIs causes lost events during downstream downtime, thread exhaustion when customer servers are slow, no audit trail for debugging, and no authenticity guarantees for receivers.

**HookRelay** decouples event ingestion from webhook delivery:
1. Clients register destination URLs and subscribe them to specific event types (`payment.success`, `order.shipped`, etc.).
2. Producer backends emit events once to `POST /api/v1/events` with an `X-API-Key` and optional `Idempotency-Key`, receiving an immediate `202 Accepted`.
3. Background workers asynchronously deliver signed HTTP `POST` requests to every matching active endpoint, retry failures with exponential backoff + jitter, record every attempt's status code/latency/response, and allow single or bulk replay of dead deliveries.

---

## Architecture

```text
  Producer Backend                  Developer Dashboard (React)
         │                                       │
         │ POST /api/v1/events                   │ JWT Bearer Auth
         │ (X-API-Key + Idempotency-Key)         │ (Endpoints / Deliveries / Replay)
         ▼                                       ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     HookRelay API (Spring Boot)                      │
│  • Event Ingestion + Idempotency Check + Atomic Fan-Out (202)        │
│  • Endpoint CRUD + SSRF URL Validation + Secret Rotation (whsec_)    │
│  • Delivery Logs + Attempt Timeline + Single & Bulk Replay           │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                                   ▼
                     ┌───────────────────────────┐
                     │     PostgreSQL (Flyway)   │
                     │  users, webhook_endpoints │
                     │  endpoint_subscriptions   │
                     │  events, deliveries       │
                     │  delivery_attempts        │
                     └─────────────┬─────────────┘
                                   │ FOR UPDATE SKIP LOCKED
                                   │ (Partial Indexes)
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│               Async Delivery Engine (Bounded Pool)                   │
│  • Polls due jobs (1s) + Crash Recovery Sweeper (60s via locked_at)  │
│  • Fresh Timestamp + HMAC-SHA256 Signing (X-Webhook-Signature)       │
│  • Strict 3s Connect / 5s Read Timeouts + HTTP Redirects Disabled    │
│  • Exponential Backoff + Random Jitter + Auto-Disable Circuit Breaker│
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Signed HTTPS POST
                                   ▼
                       Customer Webhook Endpoints
```

---

## Key Engineering Highlights

- **Multi-Instance Safe Postgres Queue:** Claims due deliveries with `SELECT ... FOR UPDATE SKIP LOCKED` backed by partial indexes (`WHERE status IN ('PENDING', 'RETRYING')` and `WHERE status = 'IN_PROGRESS'`), preventing duplicate sends across instances while keeping polling fast at scale.
- **Non-Blocking DB Transactions:** Outbound HTTP calls run outside database transactions using `TransactionTemplate` so slow receivers never exhaust the HikariCP connection pool.
- **HMAC-SHA256 Signatures & Replay Protection:** Every attempt is signed with a fresh Unix timestamp (`t=<unix>,v1=<hex>` over `<timestamp>.<rawBody>`) using per-endpoint `whsec_` secrets with constant-time verification and secret rotation.
- **Resilience & Failure Isolation:** Bounded worker thread pool with graceful shutdown, strict connect/read timeouts, exponential backoff with 0–20% jitter (preventing thundering herd spikes), automatic circuit breaker (`consecutive_failures`), and a crash-recovery sweeper for stale `IN_PROGRESS` locks.
- **Security:** Spring Security + OAuth2 Resource Server (JWT) + `X-API-Key` authentication, RBAC (`ADMIN` / `CLIENT`), and two-layer SSRF defense (DNS resolution IP blocking + `HttpClient.Redirect.NEVER`).
- **End-to-End Idempotency:** Scoped `UNIQUE (user_id, idempotency_key)` on event ingestion plus stable `X-Event-Id` headers on outbound deliveries.

---

## Tech Stack

- **Backend:** Java 21, Spring Boot 4, Spring Data JPA, Spring Security (OAuth2 Resource Server), Flyway, PostgreSQL 16
- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide Icons
- **Deployment:** Neon (PostgreSQL), Render (Dockerized Spring Boot), Vercel (React SPA)

---

## Core API Endpoints

| Method & Path | Auth | Description |
|---|---|---|
| `POST /api/v1/auth/register` | Public | Register a new workspace account & generate `wk_live_` API key |
| `POST /api/v1/auth/login` | Public | Authenticate and receive a JWT |
| `GET /api/v1/auth/me` | JWT / API Key | Fetch current user profile & API key |
| `POST /api/v1/endpoints` | JWT / API Key | Register a webhook URL + subscribed event types (SSRF-validated) |
| `GET /api/v1/endpoints` | JWT / API Key | List endpoints & subscribed events |
| `PUT /api/v1/endpoints/{id}` | JWT / API Key | Update URL, status (`ACTIVE`/`DISABLED`), or subscriptions |
| `POST /api/v1/endpoints/{id}/rotate-secret` | JWT / API Key | Rotate endpoint's `whsec_` HMAC signing secret |
| `DELETE /api/v1/endpoints/{id}` | JWT / API Key | Delete endpoint and cascade subscriptions/deliveries |
| `POST /api/v1/events` | API Key / JWT | Ingest event (`Idempotency-Key` supported) & fan out (`202 Accepted`) |
| `GET /api/v1/deliveries` | JWT / API Key | List deliveries (optional `?status=DEAD\|RETRYING\|SUCCESS\|PENDING`) |
| `GET /api/v1/deliveries/{id}/attempts` | JWT / API Key | Inspect chronological HTTP attempts, latency, and responses |
| `POST /api/v1/deliveries/{id}/replay` | JWT / API Key | Replay a `DEAD` delivery preserving attempt history |
| `POST /api/v1/endpoints/{id}/replay-dead` | JWT / API Key | Bulk-replay all `DEAD` deliveries for an endpoint |

---

## Running Locally

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Start the Spring Boot Backend
```bash
./mvnw spring-boot:run
```
Flyway automatically applies migrations `V1`–`V5` on startup. The API runs at `http://localhost:8080`.

### 3. Start the React Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
