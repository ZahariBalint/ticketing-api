# Ticketing API

A RESTful event-ticketing application built for the *Modern Web Standards* and
Data Management university courses. It combines a Next.js web application and
HTTP API with PostgreSQL, MongoDB and Redis. The API uses HAL JSON, RFC 9457
Problem Details, JWT authentication and hypermedia controls (Richardson
Maturity Model level 3).

## Features

- Public event discovery with date/location filters, sorting, pagination and
  event details.
- Admin event and ticket-type management; event images are selected through
  the Unsplash API.
- Performer applications, administrative reviews and event reviews.
- Ten-minute ticket reservations, simulated payment and downloadable tickets.
- Automatic reservation expiry and event completion.
- PostgreSQL transactions and inventory locking, MongoDB document validation
  and optimistic concurrency control, Redis caching and rate limiting.
- OpenAPI documentation and a Bruno collection for trying the API.

## Building and running

### Requirements

- Docker Desktop with Docker Compose, or Node.js 22+ and npm for local
  development.
- An Unsplash Access Key to create events with images.

### Docker Compose

Create a local `.env` file from `.env.example`, then replace the example
secrets and set your own Unsplash Access Key. Do not use development secrets
or publish credentials in a deployed environment.

```powershell
Copy-Item .env.example .env
```

From the repository root, start the application:

```powershell
docker compose up --build
```

The web application is available at [http://localhost:3000](http://localhost:3000);
the API entry point is [http://localhost:3000/api/v1](http://localhost:3000/api/v1).
Compose publishes the application and database ports on loopback only. The API
uses plain HTTP/1.1 locally.

Compose starts PostgreSQL, MongoDB and Redis, seeds the development
administrator, applies SQL migrations, runs the reservation/event maintenance
worker, and starts the Next.js app. PostgreSQL, MongoDB, Redis and optimized
Next.js images use named volumes and survive container restarts.

To intentionally remove local database and image-cache data:

```powershell
docker compose down -v
```

The local development administrator is:

| Email | Password |
|---|---|
| `admin@ticketing.local` | `admin` |

This account is for local development only. Never expose it or the default
Compose secrets to a public network.

### Local development

Start the database services in one terminal:

```powershell
docker compose up postgres mongodb redis admin-bootstrap schema-migrator
```

Install dependencies and run the Next.js development server in another
terminal:

```powershell
npm ci
npm run dev
```

The development server uses Webpack for Carbon SCSS imports. `npm run build`
uses the Next.js default Turbopack build; if Carbon SCSS resolution fails in
your environment, try `npx next build --webpack` to check a Webpack build.
The Dockerfile currently invokes `npm run build`.

Useful project checks:

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run build
```

### Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `MONGODB_URI` | MongoDB connection string |
| `MONGODB_DATABASE` | MongoDB database name; defaults to `ticketing` |
| `REDIS_URL` | Redis connection string |
| `AUTH_SECRET` | NextAuth signing secret; use a random value of at least 32 characters |
| `JWT_SECRET` | API JWT signing secret; use a different random value of at least 32 characters |
| `AUTH_URL` | Public base URL used by NextAuth |
| `AUTH_TRUST_HOST` | Enables host trust for the local Compose deployment |
| `CORS_ORIGIN` | Comma-separated list of exact browser origins allowed by CORS |
| `UNSPLASH_ACCESS_KEY` | Unsplash API key used to find and attribute event images |

The `.env.example` file is a starting point for local configuration. Replace
all example values with your own before deployment. For IP-based rate limits,
place the app behind a trusted proxy that overwrites `X-Real-IP` or
`X-Forwarded-For`; do not trust client-supplied forwarding headers.

## API discovery and resources

Start at `/api/v1`. The HAL entry point links to the event collection,
locations, authentication endpoints, API description and role-specific
resources. Follow the links in responses instead of constructing resource
URIs where practical.

| Resource | Methods and purpose |
|---|---|
| `/api/v1` | `GET`, `HEAD`: API entry point and service links |
| `/api/v1/auth/register` | `POST`: create a customer or performer account |
| `/api/v1/auth/login` | `POST`: exchange email and password for a JWT |
| `/api/v1/auth/token`, `/api/v1/auth/me` | `GET`, `HEAD`: issue/read the current API token and profile |
| `/api/v1/events` | `GET`, `HEAD`: list events; `POST`: create an event (admin) |
| `/api/v1/events/locations` | `GET`: list locations present in the event data |
| `/api/v1/events/{id}` | `GET`, `HEAD`: read; `PUT`/`PATCH`: edit (admin); `DELETE`: delete (admin) |
| `/api/v1/events/{id}/applications` | `POST`: apply to a published event (performer) |
| `/api/v1/events/{id}/applications/{applicationId}` | `PATCH`, `DELETE`: edit or withdraw a pending application |
| `/api/v1/performers/me/applications` | `GET`, `HEAD`: list the authenticated performer's applications |
| `/api/v1/admin/applications` | `GET`, `HEAD`: list applications (admin) |
| `/api/v1/admin/applications/{id}` | `PATCH`: approve or reject a pending application (admin) |
| `/api/v1/events/{id}/reviews` | `GET`: list reviews; `POST`: review an eligible completed event |
| `/api/v1/reservations` | `POST`: reserve tickets |
| `/api/v1/reservations/{id}` | `GET`, `HEAD`: read; `DELETE`: cancel a pending reservation |
| `/api/v1/reservations/{id}/payment` | `POST`: simulate payment |
| `/api/v1/reservations/{id}/ticket` | `GET`, `HEAD`: retrieve a confirmed ticket |
| `/api/v1/admin/storage-stats` | `GET`, `HEAD`: view storage/cache diagnostics (admin) |

The full OpenAPI 3.1 contract is served at
[`/openapi.yaml`](./public/openapi.yaml), and Swagger UI is available at
[`/api-docs`](http://localhost:3000/api-docs). Both are linked from the API
root.

### Event listing and filters

`GET /api/v1/events` lists published and completed events. Query parameters
can be combined:

| Parameter | Meaning |
|---|---|
| `startDate=YYYY-MM-DD` | Include events whose start date is on or after this date |
| `endDate=YYYY-MM-DD` | Include events whose start date is on or before this date |
| `location=value` | Match an event location exactly; use `/events/locations` to discover values |
| `sort=upcoming` | Put future published events first, followed by completed events (default) |
| `sort=completed` | Put completed events first, followed by future published events |
| `upcomingOnly=true` | Return only future published events |
| `page=n&limit=n` | Request pagination; the UI uses 12 events per page and the API allows up to 100 |

Dates are inclusive calendar dates in UTC. If pagination is requested, the
response includes `page`, `pageSize` and `totalPages`. Invalid dates, sort
values, booleans or page numbers return `400 Bad Request`.

```text
GET /api/v1/events?startDate=2026-09-01&endDate=2026-09-30&location=Budapest&sort=upcoming&page=1&limit=12
```

Public event details include ticket types and descriptions. Administrators
can also see non-public events. Published events become completed
automatically once their end time has passed; completed events remain
available for review. Event creation searches Unsplash using the title and
location, then the title, then a general concert query. It requires a result;
the chosen image URL, photo ID and attribution are saved with the event.

### Reservation flow

1. A customer reserves a ticket type with
   `POST /api/v1/reservations` and a JSON body such as
   `{"ticketTypeId": 1, "quantity": 2}`.
2. The reservation holds inventory for ten minutes. The response links to
   the reservation, payment and cancellation actions.
3. Pay through `POST /api/v1/reservations/{id}/payment`, using
   `{"paymentMethod": "DEMO_CARD"}` or `DEMO_WALLET`. No real payment is
   processed.
4. A confirmed reservation links to its ticket. A pending reservation can be
   cancelled; expired reservations release their inventory automatically.

Only the reservation owner or an administrator can read or cancel a
reservation. Only its customer can pay for it.

Customers may review a completed event after a confirmed reservation.
Performers may review one after an approved application. A user can submit
one review per event.

## Representations, hypermedia and errors

Successful API resources use HAL JSON (`application/hal+json`) with `_links`.
Where applicable, the same links are mirrored into the HTTP `Link` header.
Common relations include `self`, `collection`, `item`, `event`, `payment`,
`ticket` and role-specific action links. A `201 Created` response includes a
`Location` header for the created resource.

Errors use RFC 9457 Problem Details (`application/problem+json`). Common
statuses include:

| Status | Meaning |
|---|---|
| `400` | Malformed JSON, invalid identifier or query parameter |
| `401` | Missing or invalid authentication |
| `403` | Authenticated user lacks the required role or eligibility |
| `404` | Resource does not exist or is not visible to the caller |
| `409` | Conflicting state, duplicate application/review or concurrent edit |
| `410` | Reservation payment window has expired |
| `415` | Unsupported request media type |
| `422` | Syntactically valid request with invalid fields or insufficient inventory |
| `429` | Rate limit exceeded; check `Retry-After` |
| `503` | Rate limiter unavailable; the protected request is rejected safely |

## Authentication and authorization

Register with `POST /api/v1/auth/register`. Public registration supports
`ROLE_USER` and `ROLE_PERFORMER`; administrators are created by the local
seed process. Login returns a one-hour JWT. Send it on protected API requests:

```http
Authorization: Bearer <accessToken>
```

The browser application uses NextAuth for its sign-in flow; API clients use
Bearer tokens. Roles and ownership are checked at the resource boundary.
For example, only a performer may edit or withdraw their own pending
application, and only an administrator may manage events or review
applications.

### Rate limits

| Operation | Limit |
|---|---|
| Login by client IP | 15 requests per 15 minutes |
| Login by normalized email | 8 requests per 15 minutes |
| Registration by client IP | 5 requests per hour |
| Reservation creation by user | 20 requests per minute |

Limits use atomic Redis fixed-window counters. Rate-limit keys contain a
SHA-256 hash of the subject rather than its raw email or IP address. A blocked
response includes `Retry-After`, `X-RateLimit-Limit` and
`X-RateLimit-Remaining`. If Redis cannot check a limit, the request fails
with `503` instead of bypassing protection.

## Data-management layers

The application separates data according to its shape and access pattern:

```text
Browser / Bruno
       |
       v
Next.js web app and REST API
       |
       +---- PostgreSQL  relational records, transactions, audit and outbox
       +---- MongoDB     event details, performer riders and reviews
       +---- Redis       public cache, short-lived locks, counters and limits
```

### PostgreSQL: relational source of truth

PostgreSQL owns the entities with relationships and transactional constraints:

- `users` and roles;
- `events`, `ticket_types` and inventory quantities;
- `event_applications`;
- `reservations` and `payments`;
- `decision_log` and `cache_invalidation_outbox`.

Foreign keys, unique constraints, `CHECK` constraints and indexes enforce
ownership, status values, event times, inventory and duplicate prevention.
Mutations that span related records use PostgreSQL transactions. Reservation
and ticket operations use row locks and transaction-scoped advisory locks to
serialize inventory changes.

`db/init.sql` initializes a new database. The Compose `schema-migrator`
applies the idempotent scripts under `db/migrations` on startup, including
event image fields, event query indexes, fencing tokens, the decision log and
the cache invalidation outbox. This also upgrades existing Compose volumes.

### MongoDB: document-oriented event data

MongoDB stores flexible documents that do not need to be joined into every
relational transaction:

- `event_details`: event descriptions, performer information, technical
  riders and performer-specific riders;
- `reviews`: event ratings and comments.

The application creates MongoDB `$jsonSchema` validators and indexes when it
connects. Existing event-detail documents receive missing base fields and an
OCC version before the validator is enforced. Unique indexes prevent
duplicate event details and duplicate reviews by the same user for an event.

Event-detail updates use optimistic concurrency control (OCC): each document
has a monotonically incremented `version`. An update matches the version it
read and increments it atomically; if another writer changed the document
first, the operation returns `409 Conflict` rather than silently overwriting
that change.

PostgreSQL and MongoDB do not share a distributed transaction. Operations
that write both stores use ordered writes and compensating actions where
applicable; readers should still treat the stores as separate consistency
boundaries.

### Redis: cache, coordination and rate limiting

Redis provides:

- **Public event cache:** event-list and event-detail representations are
  cached for 30 seconds. Cache keys and responses expose `X-Cache` status;
  PostgreSQL remains the source of truth.
- **Inventory and reservation locks:** expiring `SET NX` leases use owner
  tokens. Lua compare-and-delete scripts prevent one request from releasing
  another request's lock.
- **Ticket-count mirror:** reservation handlers write available quantities to
  Redis as a mirror; PostgreSQL remains authoritative for inventory.
- **Rate-limit counters:** atomic Lua fixed-window counters protect login,
  registration and reservation creation.
- **Cache metrics:** hits, misses, writes, invalidations and errors are
  available through the admin storage diagnostics.

Redis leases alone cannot prevent an expired lease holder from later
attempting a stale write. Reservation creation therefore obtains a monotonic
fencing token from a PostgreSQL sequence before acquiring the lease. The
token is persisted on the ticket type; PostgreSQL rejects a token older than
the last accepted token. This keeps the ordering durable even if Redis
restarts.

### Decision log and cache invalidation outbox

`decision_log` records successful state transitions with a request ID,
actor, action, entity, outcome, details and timestamp. It is written in the
same PostgreSQL transaction as the corresponding relational change, so the
log entry commits or rolls back with that change. Scheduled maintenance is
recorded with a worker source and no user actor. Use the response's
`X-Request-ID` to correlate an API request with its log entry.

When a public-event cache invalidation cannot reach Redis, the application
queues the event ID in `cache_invalidation_outbox`. The app drains pending
entries in batches, retries failures and removes processed entries after
seven days. The maintenance worker also queues invalidations when it expires
reservations or completes events, preventing scheduled database updates from
leaving stale public cache entries.

The reservation/event maintenance SQL runs every 30 seconds. It expires
pending reservations, returns their inventory, marks elapsed published events
as completed, and records the relevant decision and cache-outbox entries.
The outbox drainer runs in the Node.js app every ten seconds.

## HTTP headers, caching, CORS and security

- **Conditional reads:** event representations carry an `ETag`. Send
  `If-None-Match` to receive `304 Not Modified` when the representation has
  not changed.
- **Cache policy:** public event reads use revalidation and the short-lived
  Redis cache. Authenticated event responses and user-specific data are
  `private, no-store` or `no-store`.
- **Diagnostics:** `X-Data-Source` reports the data source, `X-Response-Time-Ms`
  reports server processing time, `X-Cache` reports public cache status, and
  `X-Request-ID` identifies the request.
- **CORS:** `CORS_ORIGIN` is an exact, comma-separated allowlist. The API does
  not enable credentialed cross-origin requests. Browser clients may send
  `Accept`, `Authorization`, `Content-Type` and `If-None-Match`; response
  headers such as `ETag`, `Link`, `Location`, `Retry-After`, `X-Cache`,
  `X-Data-Source` and `X-Request-ID` are exposed.
- **Security headers:** the Next.js proxy adds a Content Security Policy,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and
  `Permissions-Policy`. Production HTTPS requests also receive HSTS.

The web app loads IBM Plex from Google Fonts: stylesheets are restricted to
`fonts.googleapis.com`, and font files to `fonts.gstatic.com`. Event image
requests use Unsplash.

## Trying it out

Use the API root to discover links, or try a few requests with `curl.exe`:

```powershell
curl.exe -i http://localhost:3000/api/v1
curl.exe -i "http://localhost:3000/api/v1/events?sort=upcoming&page=1&limit=12"
curl.exe -i http://localhost:3000/api/v1/events/locations
curl.exe -i -X OPTIONS http://localhost:3000/api/v1/events
```

Register and log in using the JSON fields shown by the OpenAPI contract. In
PowerShell, build request bodies with `ConvertTo-Json`:

```powershell
$registerBody = @{
  email = "customer@example.com"
  password = "example-password"
  name = "Example Customer"
  role = "ROLE_USER"
} | ConvertTo-Json
curl.exe -i -H "Content-Type: application/json" --data-binary $registerBody `
  http://localhost:3000/api/v1/auth/register

$loginBody = @{
  email = "customer@example.com"
  password = "example-password"
} | ConvertTo-Json
curl.exe -i -H "Content-Type: application/json" --data-binary $loginBody `
  http://localhost:3000/api/v1/auth/login
```

Copy the returned `accessToken` into the Bearer header for protected
operations:

```powershell
curl.exe -i -H "Authorization: Bearer <accessToken>" http://localhost:3000/api/v1/auth/me
```

The `.bruno` directory contains requests grouped by discovery, authentication,
events, applications, reservations, reviews, admin and errors. Register the
sample customer and performer, log in, then copy their tokens into the Bruno
environment. Create an event as the seeded admin before trying performer
applications or ticket reservations.

## REST constraints

The API follows the REST architectural constraints:

1. **Client-server:** the Next.js API exposes resources and representations;
   the browser and API clients handle presentation.
2. **Stateless:** each API request carries its identity in a Bearer token.
   Reservation and inventory records are domain state, not server-side
   sessions.
3. **Cache:** public event reads expose cache policy and ETags; user-specific
   representations are marked non-cacheable. Redis accelerates public reads
   without replacing PostgreSQL as the source of truth.
4. **Uniform interface:** resources have stable URIs and use standard HTTP
   methods, status codes, media types, headers and RFC 9457 errors.
   Representations describe relationships and available actions.
5. **Layered system:** the Next.js application mediates access to PostgreSQL,
   MongoDB and Redis; clients use HTTP and do not connect to storage services.
6. **Code on demand (optional):** not used.

HAL links provide hypermedia controls, placing the API at level 3 of the
Richardson Maturity Model.

## Implementation map

| Area | Main files |
|---|---|
| API entry point and HTTP response helpers | [`app/api/v1/route.ts`](./app/api/v1/route.ts), [`lib/api.ts`](./lib/api.ts) |
| Event collection, details and filters | [`app/api/v1/events/route.ts`](./app/api/v1/events/route.ts), [`app/api/v1/events/[id]/route.ts`](./app/api/v1/events/%5Bid%5D/route.ts) |
| PostgreSQL connection and transactions | [`lib/db/postgres.ts`](./lib/db/postgres.ts), [`db/init.sql`](./db/init.sql), [`db/migrations/`](./db/migrations/) |
| MongoDB validation and OCC | [`lib/db/mongodb.ts`](./lib/db/mongodb.ts) |
| Redis public-event cache and outbox | [`lib/cache/public-events.ts`](./lib/cache/public-events.ts), [`lib/cache/outbox.ts`](./lib/cache/outbox.ts), [`instrumentation.ts`](./instrumentation.ts) |
| Rate limiting and request/CORS headers | [`lib/rate-limit.ts`](./lib/rate-limit.ts), [`proxy.ts`](./proxy.ts) |
| Decision log | [`lib/db/decision-log.ts`](./lib/db/decision-log.ts) |
| Reservation and payment flow | [`app/api/v1/reservations/`](./app/api/v1/reservations/) |
| API contract | [`public/openapi.yaml`](./public/openapi.yaml) |
