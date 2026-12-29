# HookRelay — Webhook Delivery & Management Platform

A production-oriented **Webhook Delivery and Management Platform** built with **Java 21, Spring Boot 4, Spring Security (OAuth2 Resource Server), PostgreSQL 16, Flyway, and Docker**.

**Live Demo:** [https://hookrelay-plum.vercel.app](https://hookrelay-plum.vercel.app)

---

## Table of Contents

- [The Problem](#the-problem)
- [System Architecture](#system-architecture)
- [Key Engineering Highlights](#key-engineering-highlights)
- [Database Schema & Indexes](#database-schema--indexes)
- [Delivery Lifecycle](#delivery-lifecycle)
- [REST API Reference](#rest-api-reference)
- [Outbound Webhook Format & Signature Verification](#outbound-webhook-format--signature-verification)
- [Configuration & Environment Variables](#configuration--environment-variables)
- [Running Locally](#running-locally)
- [Project Structure](#project-structure)
- [Future Scaling Path](#future-scaling-path)

---

## The Problem

When a backend service (such as a payment gateway or SaaS platform) sends HTTP `POST` webhooks directly inside its core API handlers, four production failures occur immediately:

1. **Lost Notifications:** If a customer's receiving server is offline for even a few minutes, the HTTP call fails and the event is lost permanently.
2. **Thread Starvation:** If a customer's server hangs for 15–30 seconds, the sender's web server threads pile up waiting on slow external I/O, degrading or crashing the sender's own API.
3. **No Observability or Recovery:** Without attempt-level logging and replay, debugging why a customer missed an event—or re-delivering missed events after an outage—is impossible.
4. **Spoofing & SSRF Vulnerabilities:** Public webhook URLs can be forged by attackers unless payloads are cryptographically signed, and accepting arbitrary user-submitted URLs exposes the sender's internal network to Server-Side Request Forgery (SSRF).

**HookRelay** solves this by acting as a dedicated, decoupled delivery layer between producer backends and external customer webhook URLs.

---

## System Architecture

HookRelay strictly separates **fast synchronous ingestion** from **asynchronous background delivery**:

```text
  Producer Backend (e.g., Payment Service)          Client / Admin API Caller
                     │                                          │
                     │ POST /api/v1/events                      │ JWT / X-API-Key
                     │ (X-API-Key + Idempotency-Key)            │ (Endpoints / Logs / Replay)
                     ▼                                          ▼
┌───────────────────────────────────────────────────────────────────────────────────┐
│                         HookRelay API (Spring Boot 4)                             │
│                                                                                   │
│  ┌────────────────────────────────────┐   ┌────────────────────────────────────┐  │
│  │        Event Ingestion API         │   │     Endpoint, Logs & Replay API    │  │
│  │  • Per-tenant idempotency check    │   │  • Register / update / disable URL │  │
│  │  • Atomic Event + Fan-Out save     │   │  • SSRF DNS/IP validation          │  │
│  │  • Immediate 202 Accepted (~15ms)  │   │  • Rotate whsec_ signing secrets   │  │
│  └─────────────────┬──────────────────┘   │  • Query attempts & replay DEAD    │  │
│                    │                      └─────────────────┬──────────────────┘  │
│                    └───────────────────┬────────────────────┘                     │
│                                        ▼                                          │
│                        ┌───────────────────────────────┐                          │
│                        │     PostgreSQL 16 (Flyway)    │                          │
│                        │   users, webhook_endpoints,   │                          │
│                        │   endpoint_subscriptions,     │                          │
│                        │   events, deliveries,         │                          │
│                        │   delivery_attempts           │                          │
│                        └───────────────┬───────────────┘                          │
│                                        │ SELECT ... FOR UPDATE SKIP LOCKED        │
│                                        │ (Backed by Partial Indexes)              │
│                                        ▼                                          │
│  ┌─────────────────────────────────────────────────────────────────────────────┐  │
│  │                 Background Delivery Engine (Bounded Pool)                   │  │
│  │  • DeliveryDispatcher: polls due jobs (1s) + crash recovery sweeper (60s)   │  │
│  │  • DeliveryWorker: fresh timestamp + HMAC-SHA256 sign + HTTP POST           │  │
│  │  • Strict 3s connect / 5s read timeouts + HTTP redirects disabled           │  │
│  │  • Exponential backoff + jitter + auto-disable circuit breaker              │  │
│  └─────────────────────────────────────┬───────────────────────────────────────┘  │
└────────────────────────────────────────┼──────────────────────────────────────────┘
                                         │ Signed HTTPS POST
                                         ▼
                             Customer Webhook Endpoints
```

---

## Key Engineering Highlights

### 1. Decoupled Ingestion & Atomic Fan-Out
- `POST /api/v1/events` performs **zero outbound HTTP calls**.
- Inside a single `@Transactional` block, HookRelay persists the immutable `Event`, queries all matching `ACTIVE` endpoints subscribed to `eventType`, creates one `PENDING` row per endpoint in `deliveries`, and returns **`202 Accepted`** immediately.
- Because delivery jobs are persisted to PostgreSQL before returning `202`, events survive server restarts or crashes.

### 2. Multi-Instance Safe Queue (`FOR UPDATE SKIP LOCKED`)
- `DeliveryDispatcher` polls due deliveries every second using:
  ```sql
  SELECT * FROM deliveries
  WHERE status IN ('PENDING', 'RETRYING')
    AND next_retry_at <= NOW()
  ORDER BY next_retry_at ASC
  LIMIT :batchSize
  FOR UPDATE SKIP LOCKED;
  ```
- Multiple backend instances can run concurrently without claiming the same delivery twice or blocking on row locks.
- Claimed deliveries are updated to `IN_PROGRESS` with `locked_at = NOW()` and committed **before** submitting IDs to the bounded `ThreadPoolTaskExecutor` (`10` worker threads with graceful shutdown).

### 3. Non-Blocking Database Connections
- Outbound HTTP requests in `DeliveryWorker` execute **outside** any database transaction.
- Only the final state transition (`DeliveryAttempt` insert + `Delivery` status update + `WebhookEndpoint` circuit breaker update) runs inside a brief `TransactionTemplate` block—ensuring slow external receivers never exhaust the HikariCP connection pool.
- Response bodies are capped at 2 KB via `InputStream.readNBytes(2048)` to protect both JVM heap and database storage.

### 4. Exponential Backoff with Jitter & Circuit Breaker
- Failed attempts (non-2xx responses, timeouts, or network errors) are rescheduled using capped exponential backoff plus 0%–20% random jitter (`ThreadLocalRandom`) to prevent synchronized **Thundering Herd** retry spikes:
  $$\text{delay} = \min(\text{baseDelay} \times 2^{\text{attempt}-1},\ \text{maxDelay}) + \text{random}(0,\ 0.2 \times \text{delay})$$
- After `max_attempts` (default `5`), a delivery transitions to `DEAD` and increments `webhook_endpoints.consecutive_failures`.
- Once an endpoint hits `max-consecutive-failures` (default `10`) dead deliveries in a row, it is automatically switched to `DISABLED` (circuit breaker) so permanently broken URLs never starve healthy customers. Any successful `2xx` delivery resets `consecutive_failures` to `0`.

### 5. Crash Recovery Sweeper
- If a server crashes mid-delivery while a job is `IN_PROGRESS`, a `@Scheduled` sweeper runs every 60 seconds and resets rows where `status = 'IN_PROGRESS' AND locked_at < NOW() - 120s` back to `RETRYING` so no job is ever permanently orphaned.

### 6. Cryptographic Security, Replay Protection & SSRF Defense
- **Stripe-Style HMAC-SHA256 Signing:** Every attempt generates a fresh Unix timestamp and signs `<timestamp>.<rawBody>` using the endpoint's unique `whsec_` secret, sent in `X-Webhook-Signature: t=<unix>,v1=<hex>`.
- **Timing-Safe Verification:** Signature verification uses `MessageDigest.isEqual(...)` to prevent timing side-channel attacks and enforces a 5-minute timestamp window against replay attacks.
- **Dual-Layer SSRF Protection:**
  1. `UrlValidator` restricts schemes to `http`/`https`, resolves hostnames via `InetAddress.getAllByName`, and blocks loopback (`127.0.0.0/8`, `::1`), private LAN (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local/cloud metadata (`169.254.0.0/16`), and multicast ranges (`allow-private-ips=false` in production).
  2. Outbound `HttpClient` sets `HttpClient.Redirect.NEVER` to prevent `302` redirect SSRF bypasses.

### 7. Multi-Tenant Authentication & End-to-End Idempotency
- **Dual Authentication:** Stateless JWT authentication via **Spring Security OAuth2 Resource Server** (`HS256` with `NimbusJwtEncoder`/`NimbusJwtDecoder`) alongside `X-API-Key` (`wk_live_...`) authentication for machine-to-machine producer calls, plus role-based access control (`ADMIN` / `CLIENT`).
- **Tenant Isolation:** Every endpoint, event, delivery, and attempt query is scoped to the authenticated `userId`.
- **Idempotency:** Scoped `UNIQUE (user_id, idempotency_key)` on `events` ensures producer retries never create duplicate deliveries; stable `X-Event-Id` headers allow receivers to handle at-least-once delivery idempotently.

---

## Database Schema & Indexes

Schema evolution is managed strictly with **Flyway migrations (`V1`–`V5`)** and Hibernate `ddl-auto: validate` (`open-in-view: false`):

```text
users (1) ──────< (N) webhook_endpoints (1) ──────< (N) endpoint_subscriptions
  │                           │
 (1)                         (1)
  │                           │
  ▼ (N)                       ▼ (N)
events (1) ─────────────< (N) deliveries (1) ──────< (N) delivery_attempts
```

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `users` | Tenant accounts, BCrypt password hashes, `wk_live_` API keys, and roles (`ADMIN` / `CLIENT`) | `UNIQUE (email)`, `UNIQUE (api_key)` |
| `webhook_endpoints` | Registered destination URLs, `whsec_` HMAC secrets, `ACTIVE`/`DISABLED` status, `consecutive_failures` | `idx_webhook_endpoints_user_id` |
| `endpoint_subscriptions` | Event types each endpoint listens to | `UNIQUE (endpoint_id, event_type)`, `idx_endpoint_subscriptions_event_type` |
| `events` | Immutable event log and serialized JSON payloads | `UNIQUE (user_id, idempotency_key)`, `idx_events_user_created` |
| `deliveries` | Current state of each `(event, endpoint)` delivery job (`status`, `attempt_count`, `next_retry_at`, `locked_at`) | `UNIQUE (event_id, endpoint_id)`, **Partial Indexes** `idx_deliveries_due` & `idx_deliveries_stuck` |
| `delivery_attempts` | Immutable audit trail of every HTTP attempt (`http_status_code`, truncated `response_body`, `error_message`, `latency_ms`) | `idx_delivery_attempts_delivery_id` |

**Why Partial Indexes?**
Over time, `deliveries` accumulates millions of completed `SUCCESS`/`DEAD` rows. Partial indexes keep worker polling and crash recovery instantaneous forever:
```sql
CREATE INDEX idx_deliveries_due
    ON deliveries (next_retry_at)
    WHERE status IN ('PENDING', 'RETRYING');

CREATE INDEX idx_deliveries_stuck
    ON deliveries (locked_at)
    WHERE status = 'IN_PROGRESS';
```

---

## Delivery Lifecycle

```text
               ┌──────────┐
  Fan-Out ───▶ │ PENDING  │ ◀───────────────────── Manual / Bulk Replay
               └────┬─────┘                        (keeps attempt history,
                    │ Claimed (SKIP LOCKED)         adds +3 max_attempts)
                    ▼
             ┌─────────────┐  Crash Sweeper (locked_at > 120s)
             │ IN_PROGRESS │ ───────────────────┐
             └──┬───────┬──┘                    │
         2xx    │       │ Non-2xx / Timeout     │
                ▼       ▼                       ▼
         ┌─────────┐  ┌──────────┐ (attempts < max)
         │ SUCCESS │  │ RETRYING │ ──────────────┐
         └─────────┘  └────┬─────┘               │
                           │ attempts == max     │ next_retry_at <= NOW()
                           ▼                     │
                       ┌──────┐                  │
                       │ DEAD │                  └──▶ Back to IN_PROGRESS
                       └──────┘
```

---

## REST API Reference

All protected routes accept either `Authorization: Bearer <jwt>` or `X-API-Key: <wk_live_...>`. Errors use RFC 9457 `ProblemDetail` JSON.

### Health & Authentication
| Method & Path | Auth | Status | Description |
|---|---|---|---|
| `GET /health` | Public | `200` | Service health check (`{"status":"UP"}`) |
| `POST /api/v1/auth/register` | Public | `201` | Register a new `CLIENT` account and return JWT + `apiKey` |
| `POST /api/v1/auth/login` | Public | `200` | Authenticate with email/password and return JWT |
| `GET /api/v1/auth/me` | Auth | `200` | Return authenticated user profile and API key |
| `POST /api/v1/admin/users` | `ADMIN` | `201` | Provision a new client account |
| `GET /api/v1/admin/users` | `ADMIN` | `200` | List all accounts |

### Webhook Endpoints
| Method & Path | Auth | Status | Description |
|---|---|---|---|
| `POST /api/v1/endpoints` | Auth | `201` | Register a webhook URL (SSRF-validated) and event subscriptions |
| `GET /api/v1/endpoints` | Auth | `200` | List all endpoints and subscriptions owned by the caller |
| `GET /api/v1/endpoints/{id}` | Auth | `200` | Fetch a single owned endpoint |
| `PUT /api/v1/endpoints/{id}` | Auth | `200` | Update URL, description, `ACTIVE`/`DISABLED` status, or subscriptions |
| `POST /api/v1/endpoints/{id}/rotate-secret` | Auth | `200` | Generate a new `whsec_` HMAC signing secret |
| `DELETE /api/v1/endpoints/{id}` | Auth | `204` | Delete endpoint and cascade subscriptions/deliveries |

### Events, Deliveries & Replay
| Method & Path | Auth | Status | Description |
|---|---|---|---|
| `POST /api/v1/events` | Auth | `202` | Ingest event (supports `Idempotency-Key` header) and fan out deliveries |
| `GET /api/v1/events` | Auth | `200` | List ingested events with queued delivery counts |
| `GET /api/v1/deliveries` | Auth | `200` | List deliveries (optional `?status=PENDING\|IN_PROGRESS\|SUCCESS\|RETRYING\|DEAD`) |
| `GET /api/v1/deliveries/{id}` | Auth | `200` | Fetch delivery metadata and retry schedule |
| `GET /api/v1/deliveries/{id}/attempts` | Auth | `200` | Inspect ordered HTTP attempt history (status, latency, response, error) |
| `POST /api/v1/deliveries/{id}/replay` | Auth | `202` | Re-queue a `DEAD` delivery with +3 attempts while preserving history |
| `POST /api/v1/endpoints/{id}/replay-dead` | Auth | `202` | Bulk-replay all `DEAD` deliveries for an owned endpoint |

### Quick API Example

```bash
# 1. Register an account
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@company.com","password":"password123"}'

# 2. Register a webhook endpoint
curl -X POST http://localhost:8080/api/v1/endpoints \
  -H "Content-Type: application/json" \
  -H "X-API-Key: wk_live_..." \
  -d '{
    "url": "https://your-service.com/webhooks",
    "description": "Order Service",
    "eventTypes": ["payment.success", "payment.failed"]
  }'

# 3. Publish an event (returns 202 Accepted immediately)
curl -X POST http://localhost:8080/api/v1/events \
  -H "Content-Type: application/json" \
  -H "X-API-Key: wk_live_..." \
  -H "Idempotency-Key: pay_order_1001" \
  -d '{
    "eventType": "payment.success",
    "payload": { "orderId": "ORD-1001", "amount": 4999, "currency": "INR" }
  }'
```

---

## Outbound Webhook Format & Signature Verification

Each outbound `POST` delivered by `DeliveryWorker` includes:

**Headers:**
- `X-Webhook-Signature`: `t=<unix_seconds>,v1=<hmac_sha256_hex>`
- `X-Webhook-Timestamp`: `<unix_seconds>` (regenerated fresh on every retry attempt)
- `X-Event-Id`: Stable event UUID (use for idempotent deduplication)
- `X-Event-Type`: Event name (e.g., `payment.success`)
- `X-Delivery-Id`: Delivery job UUID

**JSON Envelope:**
```json
{
  "id": "864a4511-1490-40e4-865b-50f64f512b2b",
  "type": "payment.success",
  "createdAt": "2026-12-26T18:37:40.344909Z",
  "data": {
    "orderId": "ORD-1001",
    "amount": 4999,
    "currency": "INR"
  }
}
```

**Verifying in Java:**
```java
String signedPayload = timestamp + "." + rawRequestBody;
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(endpointSecret.getBytes(UTF_8), "HmacSHA256"));
String expected = HexFormat.of().formatHex(mac.doFinal(signedPayload.getBytes(UTF_8)));

boolean valid = MessageDigest.isEqual(
        expected.getBytes(UTF_8),
        receivedV1.getBytes(UTF_8)
);
```

---

## Configuration & Environment Variables

| Variable | Default (Local Dev) | Description |
|---|---|---|
| `PORT` | `8080` | HTTP server port |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5433/webhook_db` | PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `webhook_user` | Database username |
| `SPRING_DATASOURCE_PASSWORD` | `webhook_pass` | Database password |
| `JWT_SECRET` | Local dev key (≥ 32 chars) | HS256 signing secret for JWTs |
| `WEBHOOK_ALLOW_PRIVATE_IPS` | `true` (`false` in prod) | Enables/disables SSRF private-IP blocking |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed CORS origins |

Delivery tuning properties in `application.yml` (`webhook.delivery.*`): `max-attempts` (`5`), `base-delay-seconds` (`10`), `max-delay-seconds` (`3600`), `connect-timeout-ms` (`3000`), `read-timeout-ms` (`5000`), `worker-threads` (`10`), `batch-size` (`50`), `max-consecutive-failures` (`10`), `stuck-lock-seconds` (`120`).

---

## Running Locally

### Prerequisites
- Java 21
- Docker & Docker Compose

### Steps
```bash
# 1. Start PostgreSQL 16 (mapped to localhost:5433)
docker compose up -d

# 2. Run the Spring Boot application (Flyway automatically applies V1-V5)
./mvnw spring-boot:run

# 3. Verify health
curl http://localhost:8080/health
```

### Production Docker Build
```bash
docker build -t hookrelay .
docker run -p 8080:8080 \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://<host>/<db>?sslmode=require \
  -e SPRING_DATASOURCE_USERNAME=<user> \
  -e SPRING_DATASOURCE_PASSWORD=<pass> \
  -e JWT_SECRET=<32+-char-secret> \
  -e WEBHOOK_ALLOW_PRIVATE_IPS=false \
  hookrelay
```

---

## Project Structure

```text
src/main/java/com/hookrelay/webhook_platform/
├── config/          # SecurityConfig (JWT + API Key + CORS), DeliveryConfig (RestClient + ThreadPool)
├── controller/      # AuthController, AdminUserController, WebhookEndpointController, EventController, DeliveryController, HealthController
├── dto/             # Java record request/response DTOs with Jakarta Validation
├── entity/          # JPA entities (User, WebhookEndpoint, EndpointSubscription, Event, Delivery, DeliveryAttempt)
├── exception/       # GlobalExceptionHandler (RFC 9457 ProblemDetail)
├── repository/      # Spring Data JPA repositories + SKIP LOCKED & crash-recovery queries
├── security/        # TokenService, ApiKeyAuthenticationFilter, ApiKeyGenerator, WebhookSecretGenerator, HmacSigner, UrlValidator
├── service/         # AuthService, WebhookEndpointService, EventService, DeliveryService
└── worker/          # DeliveryDispatcher, DeliveryWorker, BackoffCalculator
src/main/resources/
├── application.yml
└── db/migration/    # Flyway SQL migrations V1 through V5
```

---

## Future Scaling Path

The PostgreSQL-backed queue (`FOR UPDATE SKIP LOCKED` + partial indexes) handles moderate-to-high throughput with minimal operational overhead and strong transactional consistency. At higher event volumes (thousands of events/sec), the `DeliveryDispatcher` polling layer can be replaced with **RabbitMQ** using per-delay TTL queues and a Dead Letter Exchange (DLX) while keeping PostgreSQL as the source of truth for delivery logs and replays.
