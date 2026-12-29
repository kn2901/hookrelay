# HookRelay — Webhook Delivery & Management Platform

![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Spring Security](https://img.shields.io/badge/Spring_Security-OAuth2_%2F_JWT-6DB33F?style=flat-square&logo=springsecurity&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Flyway](https://img.shields.io/badge/Flyway-Migrations-CC0200?style=flat-square&logo=flyway&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?style=flat-square&logo=docker&logoColor=white)

A multi-tenant **Webhook Delivery and Management Service** built with **Java 21, Spring Boot, PostgreSQL, Flyway, and Docker** that decouples event production from reliable outbound HTTP webhook delivery.

**Live Demo:** [https://hookrelay-plum.vercel.app](https://hookrelay-plum.vercel.app)

---

## Problem Statement

When a backend service (such as a payment gateway or order service) notifies external customer URLs directly inside synchronous request threads, four production problems occur immediately:

1. **Lost Events During Downtime:** If a receiving server is offline for a few minutes, the HTTP call fails and the notification is permanently lost.
2. **Thread Starvation:** Slow downstream servers hold request threads open, degrading or crashing the sender's own API under load.
3. **Lack of Observability & Recovery:** Without an attempt log or replay mechanism, teams cannot diagnose failed webhooks or recover missed events after an outage.
4. **Spoofing & SSRF Risks:** Unsigned webhooks allow attackers to forge requests to public customer endpoints, while unvalidated destination URLs expose the sender's internal network to Server-Side Request Forgery (SSRF).

**HookRelay** sits between event producers and external webhook receivers—accepting events durably in milliseconds (`202 Accepted`) and handling fan-out routing, cryptographic signing, exponential backoff retries, circuit breaking, audit logging, and manual/bulk replay in the background.

---

## System Architecture

```mermaid
flowchart TD
    Producer["Producer Backend Service"] -->|"POST /api/v1/events (X-API-Key + Idempotency-Key)"| API["HookRelay Spring Boot API"]
    Client["Tenant / Admin API Client"] -->|"REST API (JWT / X-API-Key)"| API

    subgraph Core["HookRelay Backend (Spring Boot)"]
        API --> Ingest["Event Ingestion & Atomic Fan-Out"]
        API --> Mgmt["Endpoint Management, SSRF Guard & Replay Service"]
        Ingest --> DB[("PostgreSQL 16 (Flyway V1-V5)")]
        Mgmt --> DB

        DB -->|"SELECT ... FOR UPDATE SKIP LOCKED"| Dispatcher["Scheduled Dispatcher & Crash Recovery Sweeper"]
        Dispatcher --> Pool["Bounded Worker Thread Pool"]
        Pool --> Signer["HMAC-SHA256 Signer + Hardened RestClient"]
    end

    Signer -->|"Signed HTTP POST (3s connect / 5s read timeout)"| SubA["Subscriber Endpoint A"]
    Signer -->|"Signed HTTP POST (isolated retries)"| SubB["Subscriber Endpoint B"]
```

### Delivery State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: Event fanned out to active endpoint
    PENDING --> IN_PROGRESS: Claimed via FOR UPDATE SKIP LOCKED
    RETRYING --> IN_PROGRESS: next_retry_at <= NOW()
    IN_PROGRESS --> SUCCESS: HTTP 2xx response
    IN_PROGRESS --> RETRYING: Non-2xx or timeout (attempt < max_attempts)
    IN_PROGRESS --> DEAD: Exhausted max_attempts
    IN_PROGRESS --> RETRYING: Crash Recovery Sweeper (stale locked_at)
    DEAD --> PENDING: Manual or Bulk Replay (+3 attempts)
    SUCCESS --> [*]
```

---

## Key System Design & Engineering Decisions

### 1. Decoupled Ingestion & Atomic Fan-Out (`202 Accepted`)
`POST /api/v1/events` performs **zero outbound network calls**. Inside a single `@Transactional` boundary, it checks `(user_id, idempotency_key)`, persists the immutable `Event`, fans out one `PENDING` `Delivery` row per matching `ACTIVE` endpoint, and immediately returns `202 Accepted`.

### 2. Multi-Instance Safe PostgreSQL Queue (`FOR UPDATE SKIP LOCKED`)
Instead of introducing premature broker complexity, PostgreSQL acts as a durable transactional queue:
- Workers claim batches using `SELECT * FROM deliveries WHERE status IN ('PENDING', 'RETRYING') AND next_retry_at <= NOW() ORDER BY next_retry_at ASC LIMIT :batchSize FOR UPDATE SKIP LOCKED`.
- Multiple application instances can poll concurrently without locking contention or double-sending the same webhook.
- Two **partial indexes** (`idx_deliveries_due` on `PENDING`/`RETRYING` rows and `idx_deliveries_stuck` on `IN_PROGRESS` rows) ensure polling only scans active work even when historical `SUCCESS` rows grow into the millions.

### 3. No Database Connections Held During Network I/O
Holding `@Transactional` across a 5-second outbound HTTP timeout would quickly exhaust HikariCP connections. `DeliveryWorker` executes the outbound HTTP `POST` **outside** any database transaction, then uses Spring's `TransactionTemplate` for a fast (~2ms) atomic write that records the `DeliveryAttempt`, updates `Delivery` status, and updates the endpoint's failure counter.

### 4. Exponential Backoff with Random Jitter
Failed attempts reschedule using capped exponential backoff with 0–20% random jitter:

$$\text{delay} = \min\left(\text{baseDelay} \times 2^{\text{attempt} - 1},\ \text{maxDelay}\right) + \text{random}(0,\ 0.2 \times \text{delay})$$

Jitter spreads retry bursts across time so hundreds of webhooks failing during a downstream outage do not slam the recovering receiver at the exact same second (*Thundering Herd* problem).

### 5. Crash Recovery & Automatic Circuit Breaker
- **Crash Recovery Sweeper:** If an application instance crashes mid-delivery after marking a row `IN_PROGRESS`, a scheduled sweeper identifies rows whose `locked_at` timestamp is older than `stuck-lock-seconds` (120s) and resets them to `RETRYING`.
- **Consecutive-Failure Circuit Breaker:** Each endpoint tracks `consecutive_failures` (reset to `0` on any `2xx` delivery). If an endpoint reaches `max-consecutive-failures` (10) consecutive `DEAD` deliveries, it is automatically switched to `DISABLED` so abandoned URLs stop consuming worker threads.

### 6. Security: HMAC-SHA256, Replay Protection & Two-Layer SSRF Defense
- **Timestamped Signatures:** Every attempt generates a fresh Unix timestamp and signs `<timestamp>.<rawBody>` using the endpoint's `whsec_` secret (`X-Webhook-Signature: t=<unix>,v1=<hex>`), binding the timestamp into the MAC to prevent replay attacks while supporting constant-time verification (`MessageDigest.isEqual`) and zero-downtime secret rotation.
- **SSRF Protection:**
  1. **Registration/Update Time (`UrlValidator`):** Enforces `http`/`https` schemes, resolves all DNS A/AAAA records via `InetAddress.getAllByName`, and blocks loopback, private LAN, link-local (`169.254.169.254` cloud metadata), and multicast IPs in production.
  2. **Delivery Time (`DeliveryConfig`):** Disables HTTP redirects (`HttpClient.Redirect.NEVER`) so a public URL cannot `302` redirect a worker into an internal network address.
- **Dual Auth & Tenant Isolation:** Supports both stateless **JWT Bearer authentication** (Spring Security OAuth2 Resource Server, `HS256`) and machine-to-machine **`X-API-Key`** authentication, with Role-Based Access Control (`ADMIN`, `CLIENT`) and strict `user_id` ownership checks on every query.

---

## Database Schema (Flyway Migrations `V1`–`V5`)

Hibernate runs with `ddl-auto: validate` and `open-in-view: false`; all schema changes are version-controlled via Flyway:

| Table | Purpose | Key Constraints & Indexes |
|---|---|---|
| `users` | Tenant & admin accounts, BCrypt password hashes, `wk_live_` API keys, and role (`ADMIN` / `CLIENT`) | `UNIQUE (email)`, `UNIQUE (api_key)` |
| `webhook_endpoints` | Destination URLs, `whsec_` signing secrets, `ACTIVE`/`DISABLED` status, and `consecutive_failures` | `FK (user_id) ON DELETE CASCADE`, `idx_webhook_endpoints_user_id` |
| `endpoint_subscriptions` | Many-to-one event type subscriptions per endpoint | `UNIQUE (endpoint_id, event_type)`, `idx_endpoint_subscriptions_event_type` |
| `events` | Immutable ingested event payloads and producer idempotency keys | `UNIQUE (user_id, idempotency_key)`, `idx_events_user_created` |
| `deliveries` | Current state of each `(event, endpoint)` delivery job (`status`, `attempt_count`, `next_retry_at`, `locked_at`) | `UNIQUE (event_id, endpoint_id)`, partial indexes `idx_deliveries_due` & `idx_deliveries_stuck` |
| `delivery_attempts` | Immutable audit log of every HTTP try (status code, truncated 2 KB response body, error, `latency_ms`) | `idx_delivery_attempts_delivery_id (delivery_id, attempt_number)` |

---

## Outbound Webhook Contract

Every webhook `POST` sent to a subscriber endpoint includes a signed JSON envelope and verification headers:

```http
POST https://api.merchant.com/webhooks/payments HTTP/1.1
Content-Type: application/json
User-Agent: HookRelay-Webhook/1.0
X-Event-Id: 864a4511-1490-40e4-865b-50f64f512b2b
X-Delivery-Id: 0a68aa61-0299-4680-8623-7fcddac9e98f
X-Event-Type: payment.success
X-Webhook-Timestamp: 1735238261
X-Webhook-Signature: t=1735238261,v1=a4f92c8e7b1d4e09...

{
  "id": "864a4511-1490-40e4-865b-50f64f512b2b",
  "type": "payment.success",
  "createdAt": "2026-12-26T18:37:40.344909Z",
  "data": {
    "orderId": "ORD-1002",
    "amount": 4999,
    "currency": "INR"
  }
}
```

**Verifying the signature on a receiving service (Java):**
```java
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(endpointSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
String expected = HexFormat.of().formatHex(
    mac.doFinal((timestamp + "." + rawRequestBody).getBytes(StandardCharsets.UTF_8))
);
boolean valid = MessageDigest.isEqual(
    expected.getBytes(StandardCharsets.UTF_8),
    receivedV1.getBytes(StandardCharsets.UTF_8)
);
```

---

## REST API Reference

Error responses follow the **RFC 9457 (`application/problem+json`)** `ProblemDetail` standard.

| Method | Endpoint | Auth | Status | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | `201` | Register a client account; returns JWT & `wk_live_` API key |
| `POST` | `/api/v1/auth/login` | Public | `200` | Authenticate with email/password and issue JWT |
| `GET` | `/api/v1/auth/me` | JWT / API Key | `200` | Get authenticated account profile & API key |
| `POST` | `/api/v1/admin/users` | JWT (`ADMIN`) | `201` | Provision a new client account (RBAC-protected) |
| `GET` | `/api/v1/admin/users` | JWT (`ADMIN`) | `200` | List all registered accounts |
| `POST` | `/api/v1/endpoints` | JWT / API Key | `201` | Register a webhook URL + event subscriptions (SSRF-validated) |
| `GET` | `/api/v1/endpoints` | JWT / API Key | `200` | List all endpoints owned by the authenticated tenant |
| `GET` | `/api/v1/endpoints/{id}` | JWT / API Key | `200` | Fetch a single endpoint and its subscribed events |
| `PUT` | `/api/v1/endpoints/{id}` | JWT / API Key | `200` | Update URL, description, `ACTIVE`/`DISABLED` status, or events |
| `POST` | `/api/v1/endpoints/{id}/rotate-secret` | JWT / API Key | `200` | Generate and rotate a fresh `whsec_` signing secret |
| `DELETE` | `/api/v1/endpoints/{id}` | JWT / API Key | `204` | Delete endpoint and cascade subscriptions/deliveries |
| `POST` | `/api/v1/events` | API Key / JWT | `202` | Ingest an event (`Idempotency-Key` header optional) & fan out |
| `GET` | `/api/v1/events` | API Key / JWT | `200` | List ingested events with queued delivery counts |
| `GET` | `/api/v1/deliveries` | JWT / API Key | `200` | List deliveries (optional `?status=PENDING\|RETRYING\|SUCCESS\|DEAD`) |
| `GET` | `/api/v1/deliveries/{id}` | JWT / API Key | `200` | Get details for a specific delivery |
| `GET` | `/api/v1/deliveries/{id}/attempts` | JWT / API Key | `200` | Get ordered HTTP attempt logs, status codes, errors & latency |
| `POST` | `/api/v1/deliveries/{id}/replay` | JWT / API Key | `202` | Re-queue a `DEAD` delivery (+3 attempts, preserving history) |
| `POST` | `/api/v1/endpoints/{id}/replay-dead` | JWT / API Key | `202` | Bulk-replay all `DEAD` deliveries for an endpoint |
| `GET` | `/health` | Public | `200` | Service health check (`{"status": "UP"}`) |

---

## Tech Stack

- **Language & Runtime:** Java 21
- **Framework:** Spring Boot 4.2 (`Spring Web MVC`, `RestClient`, `Spring Data JPA`, `Bean Validation`, `Spring Scheduling`)
- **Security:** Spring Security, OAuth2 Resource Server (Nimbus `HS256` JWT), `BCrypt`, custom `X-API-Key` filter, `javax.crypto.Mac` (`HmacSHA256`)
- **Database & Migrations:** PostgreSQL 16, Flyway (`V1`–`V5`), HikariCP
- **Containerization & Build:** Maven, Multi-stage Docker (`eclipse-temurin:21-jre-alpine`), Docker Compose

---

## Running Locally

### Prerequisites
- **Java 21+**
- **Docker & Docker Compose**

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Run the Spring Boot Service
```bash
./mvnw spring-boot:run
```
On startup, Flyway automatically executes `V1`–`V5` and starts the API on `http://localhost:8080`.

### 3. Quick API Walkthrough (`cURL`)

```bash
# 1. Create an account (returns JWT token and wk_live_... apiKey)
curl -s -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@company.com","password":"password123"}'

# 2. Register a webhook destination URL
curl -s -X POST http://localhost:8080/api/v1/endpoints \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <YOUR_API_KEY>" \
  -d '{
    "url": "https://webhook.site/<your-id>",
    "description": "Order Fulfillment Service",
    "eventTypes": ["payment.success", "order.shipped"]
  }'

# 3. Publish an event (returns 202 Accepted immediately)
curl -i -X POST http://localhost:8080/api/v1/events \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <YOUR_API_KEY>" \
  -H "Idempotency-Key: pay_501" \
  -d '{
    "eventType": "payment.success",
    "payload": { "orderId": "ORD-501", "amount": 4999, "currency": "INR" }
  }'

# 4. Inspect deliveries and attempt logs
curl -s http://localhost:8080/api/v1/deliveries \
  -H "X-API-Key: <YOUR_API_KEY>"
```

---

## Environment Configuration

All settings in `src/main/resources/application.yml` are externalized with sensible local defaults:

| Environment Variable | Default (Local) | Description |
|---|---|---|
| `PORT` | `8080` | HTTP server port |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5433/webhook_db` | PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `webhook_user` | Database user |
| `SPRING_DATASOURCE_PASSWORD` | `webhook_pass` | Database password |
| `JWT_SECRET` | *(local dev key)* | `HS256` signing key (minimum 32 bytes) |
| `WEBHOOK_ALLOW_PRIVATE_IPS` | `true` (`false` in prod) | Blocks private/loopback/metadata IPs when `false` |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed origins |
