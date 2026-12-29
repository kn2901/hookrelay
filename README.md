<div align="center">

# HookRelay

**A reliable webhook delivery and management backend built with Java 21, Spring Boot, and PostgreSQL.**

![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Spring Security](https://img.shields.io/badge/Spring_Security-JWT_%2B_API_Key-6DB33F?style=flat-square&logo=springsecurity&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Flyway](https://img.shields.io/badge/Flyway-Migrations-CC0200?style=flat-square&logo=flyway&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker&logoColor=white)

**[Live Demo](https://hookrelay-plum.vercel.app)** · **[How It Works](#how-it-works)** · **[Design Highlights](#engineering--design-highlights)** · **[API Reference](#api-reference)** · **[Run Locally](#running-locally)**

</div>

---

## Why HookRelay?

Suppose a payment service needs to notify an e-commerce store whenever a payment succeeds. If the payment service sends an HTTP `POST` request directly inside its own API:

- **Temporary downtime drops events:** If the store's server is offline for 5 minutes, the request fails and the notification is lost.
- **Slow receivers stall your app:** If a customer's server takes 15 seconds to respond, your own API threads get tied up waiting.
- **No visibility or recovery:** When a customer says *"we never got that event"*, there is no attempt log and no way to resend it.
- **Security gaps:** Unsigned requests can be forged by anyone, and sending requests to user-submitted URLs opens your server to SSRF attacks.

**HookRelay** solves this by sitting between your backend and external webhook URLs. Your app sends an event to HookRelay once and gets an instant **`202 Accepted`**, while background workers handle routing, signing, retries, logging, and replay.

---

## Key Features

- **Endpoint Registration & Subscriptions:** Register multiple webhook URLs per account, subscribe each URL to specific events (e.g., `payment.success`, `order.shipped`), and enable or pause endpoints anytime.
- **Fast Async Ingestion (`202 Accepted`):** Saves the event and queues delivery jobs in PostgreSQL inside one transaction—never making the caller wait for outbound HTTP calls.
- **Automatic Retries with Backoff & Jitter:** Retries failed deliveries on an increasing delay (`10s → 20s → 40s → 80s`, capped at 1 hour) plus random jitter to avoid retry spikes.
- **HMAC-SHA256 Signing & Secret Rotation:** Signs every outbound webhook using a fresh Unix timestamp and a per-endpoint `whsec_` secret, with instant secret rotation.
- **Idempotency Protection:** Supports an `Idempotency-Key` header (scoped per account) so retries from your own backend never create duplicate webhooks.
- **Full Delivery Logs & Replay:** Tracks every individual HTTP attempt (status code, latency in ms, error message, response snippet) and lets you replay a single `DEAD` delivery or bulk-replay all `DEAD` deliveries for an endpoint.
- **Crash Recovery & Circuit Breaker:** Automatically recovers jobs left `IN_PROGRESS` after a server crash, and auto-disables endpoints after 10 consecutive dead deliveries.
- **Multi-Tenant Security:** Supports both JWT login (Spring Security OAuth2 Resource Server) and `X-API-Key` authentication, role-based access (`ADMIN` / `CLIENT`), tenant isolation, and SSRF protection.

---

## How It Works

### Architecture

```mermaid
flowchart TD
    Producer["Your Backend Service"] -->|"POST /api/v1/events (X-API-Key)"| API["HookRelay Spring Boot API"]
    User["Authenticated Client"] -->|"Manage URLs, Logs & Replay (JWT / API Key)"| API

    subgraph HookRelay["HookRelay Service"]
        API --> Ingest["Event Ingestion & Fan-Out (202 Accepted)"]
        API --> Manage["Endpoints CRUD, SSRF Validator & Replay"]
        Ingest --> DB[("PostgreSQL 16")]
        Manage --> DB

        DB -->|"Claim due jobs (FOR UPDATE SKIP LOCKED)"| Poller["Scheduled Dispatcher & Crash Sweeper"]
        Poller --> Pool["Bounded Worker Thread Pool (10 threads)"]
        Pool --> Sender["HMAC Signer + HTTP RestClient"]
    end

    Sender -->|"Signed POST (3s connect / 5s read timeout)"| URL1["Customer URL A"]
    Sender -->|"Isolated retries on failure"| URL2["Customer URL B"]
```

### Delivery Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: Event matched to ACTIVE endpoint
    PENDING --> IN_PROGRESS: Claimed by worker
    RETRYING --> IN_PROGRESS: Next retry time reached
    IN_PROGRESS --> SUCCESS: 2xx response
    IN_PROGRESS --> RETRYING: Failed (attempts left)
    IN_PROGRESS --> DEAD: Max attempts reached
    IN_PROGRESS --> RETRYING: Crash sweeper (locked > 2 mins)
    DEAD --> PENDING: Manual or Bulk Replay (+3 attempts)
    SUCCESS --> [*]
```

---

## Engineering & Design Highlights

| Challenge | How HookRelay Handles It |
|---|---|
| **Two workers sending the same webhook twice** | Uses PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED` when claiming due batches, so multiple app instances safely process different rows without overlap. |
| **Slow table scans as history grows** | Uses two PostgreSQL **partial indexes** (`idx_deliveries_due` for `PENDING`/`RETRYING` rows and `idx_deliveries_stuck` for `IN_PROGRESS` rows), so polling ignores millions of completed `SUCCESS` rows. |
| **Slow receivers exhausting DB connections** | Outbound HTTP calls run **outside** `@Transactional`. After the HTTP response arrives, a short `TransactionTemplate` block (~2ms) saves the attempt log and updates statuses atomically. |
| **Retry storms after an outage (Thundering Herd)** | `BackoffCalculator` adds `0%–20%` random jitter on top of exponential backoff (`10s * 2^(attempt - 1)`), spreading retries smoothly instead of slamming a recovering server at the same second. |
| **Server crashing mid-delivery** | Claimed deliveries record `locked_at`. A background sweeper runs every 60s and resets any `IN_PROGRESS` row locked for more than 2 minutes back to `RETRYING`. |
| **Permanently broken customer URLs** | Tracks `consecutive_failures` per endpoint. Any `2xx` resets it to `0`; 10 consecutive `DEAD` deliveries automatically switch the endpoint to `DISABLED`. |
| **Forged or replayed webhooks** | Every attempt generates a fresh Unix timestamp and signs `<timestamp>.<rawBody>` with HMAC-SHA256 (`X-Webhook-Signature: t=...,v1=...`) verified in constant time via `MessageDigest.isEqual`. |
| **SSRF attacks via registered URLs** | Two-layer defense: `UrlValidator` resolves DNS and blocks loopback, private LAN, and cloud metadata IPs (`169.254.169.254`) in production, and `RestClient` disables HTTP redirects (`HttpClient.Redirect.NEVER`). |
| **Huge error responses filling RAM or disk** | Worker reads at most `2048` bytes from receiver response streams (`readNBytes(2048)`) with strict `3s` connect and `5s` read timeouts. |

---

## Database Schema

All schema changes are versioned using **Flyway (`V1`–`V5`)**, with Hibernate set to `ddl-auto: validate` and `open-in-view: false`.

| Table | What It Stores | Key Constraints / Indexes |
|---|---|---|
| `users` | Accounts, BCrypt password hashes, `wk_live_` API keys, and role (`ADMIN` / `CLIENT`) | `UNIQUE (email)`, `UNIQUE (api_key)` |
| `webhook_endpoints` | Registered URLs, `whsec_` signing secrets, `ACTIVE`/`DISABLED` status, `consecutive_failures` | `FK (user_id) ON DELETE CASCADE`, index on `user_id` |
| `endpoint_subscriptions` | Event types each endpoint subscribes to | `UNIQUE (endpoint_id, event_type)`, index on `event_type` |
| `events` | Immutable event records (`event_type`, JSON `payload`, `idempotency_key`) | `UNIQUE (user_id, idempotency_key)`, index on `(user_id, created_at DESC)` |
| `deliveries` | Current state of each `(event, endpoint)` job (`status`, `attempt_count`, `next_retry_at`, `locked_at`) | `UNIQUE (event_id, endpoint_id)`, partial indexes `idx_deliveries_due` & `idx_deliveries_stuck` |
| `delivery_attempts` | Full history of every HTTP try (`http_status_code`, `response_body`, `error_message`, `latency_ms`) | Index on `(delivery_id, attempt_number)` |

> **Why separate `deliveries` and `delivery_attempts`?**
> `deliveries` tracks the current job state (1 row per event + endpoint), while `delivery_attempts` keeps an append-only timeline of every try—so retries and replays never overwrite earlier debugging logs.

---

## Outbound Webhook Format & Verification

Every HTTP `POST` sent by HookRelay includes these headers and JSON envelope:

```http
POST https://mystore.com/api/webhooks HTTP/1.1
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

### Verifying the Signature (Java)

```java
// 1. Parse "t" (timestamp) and "v1" (signature) from X-Webhook-Signature
// 2. Reject if timestamp is older than 5 minutes (300s)
// 3. Recompute HMAC-SHA256 over "<timestamp>.<rawRequestBody>" using your whsec_ secret
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(endpointSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
String expected = HexFormat.of().formatHex(
    mac.doFinal((timestamp + "." + rawRequestBody).getBytes(StandardCharsets.UTF_8))
);

boolean isValid = MessageDigest.isEqual(
    expected.getBytes(StandardCharsets.UTF_8),
    receivedV1.getBytes(StandardCharsets.UTF_8)
);
```

---

## Project Structure

```text
├── Dockerfile                           # Multi-stage Maven + Temurin JRE 21 build
├── docker-compose.yml                   # Local PostgreSQL 16 container
├── pom.xml                              # Spring Boot 4.2 + Java 21 dependencies
└── src/main/
    ├── java/com/hookrelay/webhook_platform/
    │   ├── config/                      # SecurityConfig (JWT/CORS/RBAC), DeliveryConfig (RestClient & thread pool)
    │   ├── controller/                  # Auth, AdminUser, WebhookEndpoint, Event, Delivery, Health controllers
    │   ├── dto/                         # Java record request & response DTOs with Bean Validation
    │   ├── entity/                      # JPA entities & status enums
    │   ├── exception/                   # GlobalExceptionHandler (RFC 9457 ProblemDetail)
    │   ├── repository/                  # Spring Data JPA repositories + FOR UPDATE SKIP LOCKED queries
    │   ├── security/                    # ApiKeyAuthenticationFilter, TokenService, HmacSigner, UrlValidator, generators
    │   ├── service/                     # AuthService, WebhookEndpointService, EventService, DeliveryService
    │   └── worker/                      # DeliveryDispatcher, DeliveryWorker, BackoffCalculator
    └── resources/
        ├── application.yml              # Externalized config with local defaults
        └── db/migration/                # Flyway SQL migrations (V1 through V5)
```

---

## API Reference

All errors return consistent **RFC 9457 (`ProblemDetail`)** JSON responses. Protected endpoints accept either `Authorization: Bearer <jwt>` or `X-API-Key: <wk_live_...>`.

### Auth & Accounts
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Create a new client account; returns JWT & `wk_live_` API key (`201`) |
| `POST` | `/api/v1/auth/login` | Public | Sign in and receive a JWT (`200`) |
| `GET` | `/api/v1/auth/me` | JWT / API Key | Get current account details & API key (`200`) |
| `POST` | `/api/v1/admin/users` | `ADMIN` only | Provision a new client account (`201`) |
| `GET` | `/api/v1/admin/users` | `ADMIN` only | List all accounts (`200`) |

### Webhook Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/endpoints` | JWT / API Key | Register a URL + subscribed event types (`201`) |
| `GET` | `/api/v1/endpoints` | JWT / API Key | List all endpoints owned by the user (`200`) |
| `GET` | `/api/v1/endpoints/{id}` | JWT / API Key | Get details for a single endpoint (`200`) |
| `PUT` | `/api/v1/endpoints/{id}` | JWT / API Key | Update URL, description, status (`ACTIVE`/`DISABLED`), or events (`200`) |
| `POST` | `/api/v1/endpoints/{id}/rotate-secret` | JWT / API Key | Generate a new `whsec_` signing secret (`200`) |
| `DELETE` | `/api/v1/endpoints/{id}` | JWT / API Key | Delete endpoint and its subscriptions/deliveries (`204`) |

### Events, Deliveries & Replay
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/events` | API Key / JWT | Ingest an event (optional `Idempotency-Key` header) & fan out (`202`) |
| `GET` | `/api/v1/events` | API Key / JWT | List ingested events with queued delivery counts (`200`) |
| `GET` | `/api/v1/deliveries` | JWT / API Key | List deliveries (optional `?status=PENDING\|RETRYING\|SUCCESS\|DEAD`) (`200`) |
| `GET` | `/api/v1/deliveries/{id}` | JWT / API Key | Get details for one delivery (`200`) |
| `GET` | `/api/v1/deliveries/{id}/attempts` | JWT / API Key | View chronological HTTP attempts, latency, and responses (`200`) |
| `POST` | `/api/v1/deliveries/{id}/replay` | JWT / API Key | Replay a `DEAD` delivery with 3 fresh attempts (`202`) |
| `POST` | `/api/v1/endpoints/{id}/replay-dead` | JWT / API Key | Bulk-replay all `DEAD` deliveries for an endpoint (`202`) |
| `GET` | `/health` | Public | Health check endpoint (`{"status": "UP"}`) (`200`) |

---

## Tech Stack

- **Language & Runtime:** Java 21
- **Framework:** Spring Boot 4.2 (Web MVC, `RestClient`, Data JPA, Bean Validation, Scheduling)
- **Security:** Spring Security, OAuth2 Resource Server (`HS256` JWT), `BCrypt`, custom `X-API-Key` filter, `javax.crypto.Mac` (`HmacSHA256`)
- **Database:** PostgreSQL 16, Flyway, HikariCP
- **Build & Packaging:** Maven, Docker (multi-stage build), Docker Compose

---

## Running Locally

### Prerequisites
- Java 21+
- Docker & Docker Compose

### 1. Start PostgreSQL
```bash
docker compose up -d
```

### 2. Run the Application
```bash
./mvnw spring-boot:run
```
Flyway automatically creates all tables (`V1`–`V5`), and the API starts on **`http://localhost:8080`**.

### 3. Try It in 4 Commands (`cURL`)

```bash
# 1. Register an account (copy the "apiKey" from the response)
curl -s -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@company.com","password":"password123"}'

# 2. Register a destination URL (you can get a free test URL from https://webhook.site)
curl -s -X POST http://localhost:8080/api/v1/endpoints \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <YOUR_API_KEY>" \
  -d '{
    "url": "https://webhook.site/<your-id>",
    "description": "Order Service",
    "eventTypes": ["payment.success", "order.shipped"]
  }'

# 3. Send an event (returns 202 Accepted immediately)
curl -i -X POST http://localhost:8080/api/v1/events \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <YOUR_API_KEY>" \
  -H "Idempotency-Key: pay_order_501" \
  -d '{
    "eventType": "payment.success",
    "payload": { "orderId": "ORD-501", "amount": 4999, "currency": "INR" }
  }'

# 4. Check delivery status and attempt logs
curl -s http://localhost:8080/api/v1/deliveries \
  -H "X-API-Key: <YOUR_API_KEY>"
```

---

## Environment Variables

All runtime settings in `src/main/resources/application.yml` can be overridden with environment variables:

| Variable | Local Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP server port |
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5433/webhook_db` | PostgreSQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `webhook_user` | Database username |
| `SPRING_DATASOURCE_PASSWORD` | `webhook_pass` | Database password |
| `JWT_SECRET` | *(local dev fallback)* | `HS256` signing key (minimum 32 characters) |
| `WEBHOOK_ALLOW_PRIVATE_IPS` | `true` (`false` in prod) | Blocks private, loopback, and metadata IPs when `false` |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed CORS origins |
