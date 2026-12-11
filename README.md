# ticketing-api
A RESTful Ticketing API built for a Data Management &amp;amp; Web API university course, featuring HATEOAS (RMM Level 3), hybrid storage (PostgreSQL, MongoDB, Redis), and RFC-compliant standards.

## Local Docker setup

Install and start Docker Desktop, then from the repository root run:

```powershell
docker compose up --build
```

Compose starts PostgreSQL, MongoDB, Redis, the reservation-expiry worker, and the Next.js app. Open [http://localhost:3000](http://localhost:3000); the API root is [http://localhost:3000/api/v1](http://localhost:3000/api/v1). Next.js serves plain HTTP/1.1 directly, without a proxy or certificates. The app port is bound to loopback; do not expose it to an untrusted network.

The development server uses Webpack to resolve Carbon's SCSS imports. In this workspace, the existing `build` script invokes Turbopack, which currently fails to resolve Carbon's SCSS imports; `npx next build --webpack` is the working production build command.


Authentication uses email and password. The Compose configuration uses development-only authentication secrets by default. To use your own, copy `.env.example` to `.env` and set `AUTH_SECRET` and `JWT_SECRET`; each must be at least 32 characters, and they should be different.

```powershell
Copy-Item .env.example .env
```

Event creation searches Unsplash once using the event title and location. Register an Unsplash application and set its Access Key as `UNSPLASH_ACCESS_KEY` in `.env`; the selected image URL, photo ID, and attribution are saved on the event in PostgreSQL. Event cards use Next.js image optimization with a one-year minimum cache lifetime. The `next_image_cache` Docker volume preserves optimized images when the app container is recreated. Removing volumes with `docker compose down -v` also removes this cache.

For an existing PostgreSQL volume created before event images were added, apply the schema update once from the repository root:

```powershell
Get-Content .\db\migrations\002_event_images.sql | docker compose exec -T postgres psql -U ticketing -d ticketing
```

Fresh databases receive the image columns through `db/init.sql`.

For an existing PostgreSQL volume, add the event query index once:

```powershell
Get-Content .\db\migrations\003_event_query_indexes.sql | docker compose exec -T postgres psql -U ticketing -d ticketing
```

Fresh databases receive this index through `db/init.sql`. MongoDB creates the review uniqueness and event/date indexes when the application first connects.

For local development, Compose seeds an admin account automatically:

- Email: `admin@ticketing.local`
- Password: `admin`

Sign in at `/login`, then open `/admin/events/new` to create an event. The admin overview also provides an event-editing modal for changing event details and managing multiple ticket types. The password is stored as a bcrypt hash in PostgreSQL. **This well-known development password must never be used in a deployed or publicly accessible environment.**

## Event and performer application API

| Operation | HTTP method and endpoint | Success | Implementation |
| --- | --- | --- | --- |
| Create event | `POST /api/v1/events` | `201 Created` | [events route](./app/api/v1/events/route.ts) |
| Edit event | `PUT` (replace) or `PATCH` (partial update) `/api/v1/events/{id}` | `200 OK` | [event item route](./app/api/v1/events/%5Bid%5D/route.ts) |
| Delete event | `DELETE /api/v1/events/{id}` | `204 No Content` | [event item route](./app/api/v1/events/%5Bid%5D/route.ts) |
| Create application | `POST /api/v1/events/{id}/applications` | `201 Created` | [event applications route](./app/api/v1/events/%5Bid%5D/applications/route.ts) |
| Edit pending application | `PATCH /api/v1/events/{eventId}/applications/{applicationId}` | `200 OK` | [performer application item route](./app/api/v1/events/%5Bid%5D/applications/%5BapplicationId%5D/route.ts) |
| Delete pending application | `DELETE /api/v1/events/{eventId}/applications/{applicationId}` | `204 No Content` | [performer application item route](./app/api/v1/events/%5Bid%5D/applications/%5BapplicationId%5D/route.ts) |
| Review application | `PATCH /api/v1/admin/applications/{id}` | `200 OK` | [admin application route](./app/api/v1/admin/applications/%5Bid%5D/route.ts) |

Only the performer who submitted an application can edit or delete it, and only while its status is `PENDING`; attempts after the admin approves or rejects it return `409 Conflict`. Event and application requests also use `400 Bad Request` for malformed IDs or JSON, `401 Unauthorized` for missing/invalid authentication, `403 Forbidden` for an incorrect role, `404 Not Found` for missing or inaccessible records, `415 Unsupported Media Type` for an unsupported merge-patch content type, `422 Unprocessable Content` for invalid fields, and `500 Internal Server Error` for unexpected failures. `409 Conflict` is also used for duplicate applications and event/ticket constraints.

## HTTP headers, CORS, and fonts

Use `Accept: application/hal+json, application/problem+json` to declare the response formats the API returns. JSON writes use `Content-Type: application/json`; merge-patch writes use `Content-Type: application/merge-patch+json`; protected routes use `Authorization: Bearer <token>`. HAL response links are also returned in the HTTP `Link` header with `rel` and `method` parameters; CORS exposes this header to allowed browser origins. GET responses include an `ETag`, so clients can send `If-None-Match: <etag>` and receive `304 Not Modified` when the resource has not changed. The API returns `Location` for created or modified resources, `X-Data-Source`, `X-Response-Time-Ms`, and `X-Cache` on public event reads. Public event representations use a short-lived Redis cache with write-triggered invalidation; authenticated event responses remain `private, no-store`. The admin storage statistics show application-level event-cache hits, misses, writes, invalidations, and errors.

The API CORS policy allows only the exact origins listed in `CORS_ORIGIN` (comma-separated for multiple origins), and allows `Accept`, `Authorization`, `Content-Type`, and `If-None-Match`. It exposes `ETag`, `Location`, `X-Cache`, `X-Data-Source`, and `X-Response-Time-Ms`. It does not enable credentialed cross-origin requests. CORS controls which websites may read API responses; the Content Security Policy controls resource sources. The CSP permits stylesheets from `fonts.googleapis.com` and font files only from `fonts.gstatic.com`. IBM Plex is loaded from Google Fonts and is not bundled in `public/fonts`.

The Next.js server handles plain HTTP/1.1 directly. Do not manually set hop-by-hop headers such as `Connection`, `Keep-Alive`, or `Transfer-Encoding`.

## REST constraints and API documentation

The API follows the REST constraints as follows:

- **Client-server:** the Next.js API exposes HTTP resources and representations; the browser and Bruno clients handle presentation and request orchestration.
- **Stateless:** each API request carries its identity in a signed, expiring JWT Bearer token (or, for browser pages, the JWT-backed NextAuth cookie). No API workflow depends on server-side session state. Reservation and inventory records are domain data, not sessions.
- **Cache:** public event GET responses carry `Cache-Control` and an `ETag`, and their representations are cached briefly in Redis; private or changing responses use `private, no-store` or `no-store`. Clients can use `If-None-Match` to receive `304 Not Modified`.
- **Uniform interface:** resources have stable URI patterns, use standard HTTP methods and status codes, and return HAL JSON links and affordances. `Content-Type`, `Accept`, status codes, and Problem Details make messages self-descriptive; links communicate relationships and available actions.
- **Layered system:** The browser connects to the Next.js HTTP/1.1 server, which uses PostgreSQL, MongoDB, and Redis behind the application boundary.
- **Code-on-demand:** not used; it is optional in the assignment.

The API root at `/api/v1` is the entry point. Its HAL links lead to the event collection, authentication operations and role-specific resources. HAL responses use registered relation types such as `self`, `collection`, `item`, `profile`, and `payment`; action links state their HTTP method.

The local database seeds an administrator, and public registration creates customer or performer accounts. The API checks roles and ownership: for example, only the submitting performer can edit or delete their pending application, and only the reservation owner or an administrator can access a reservation.

The OpenAPI 3.1 description is served at [`/openapi.yaml`](./public/openapi.yaml), and the interactive Swagger UI is available at [`/api-docs`](http://localhost:3000/api-docs). Both URLs are linked from the API root. `public/openapi.yaml` is the canonical contract and is included in the standalone Docker image.

Bruno's `Events/09_Conditional_GET_Events` request sends `If-None-Match: *` and expects `304 Not Modified`. It can be run after configuring the collection environment; no TLS certificate is required.

The Bruno collection groups requests by API resource under `.bruno` (Discovery, Auth, Events, Applications, Reservations, Reviews, Admin, and Errors). Register the sample customer and performer once, run their login requests, then copy each response's `accessToken` into the matching token variable in the local environment. The local seeded admin credentials are prefilled. After creating an event, copy its event and ticket type IDs into the environment; after applying or reserving, copy the returned application or reservation ID as needed. Review requests require a completed event plus a confirmed customer reservation or an approved performer application. Use a fresh email if you register the sample accounts again.

The database data is stored in Docker volumes and survives container restarts. Stop the services with `Ctrl+C` or `docker compose down`. To intentionally remove all local database data as well, run `docker compose down -v`.

The database ports are also published on `localhost` for tools such as Bruno or database clients. From inside the app container, the Compose service names (`postgres`, `mongodb`, `redis`) are used instead.
