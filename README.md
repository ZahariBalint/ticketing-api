# ticketing-api
A RESTful Ticketing API built for a Data Management &amp;amp; Web API university course, featuring HATEOAS (RMM Level 3), hybrid storage (PostgreSQL, MongoDB, Redis), and RFC-compliant standards.

## Local Docker setup

Install and start Docker Desktop, then from the repository root run:

```powershell
docker compose up --build
```

Compose starts PostgreSQL, MongoDB, Redis, the reservation-expiry worker, and the Next.js app. Open [http://localhost:3000](http://localhost:3000). The API root is [http://localhost:3000/api/v1](http://localhost:3000/api/v1).

Next.js 16 is configured to use Webpack for development and production builds because Turbopack currently fails to resolve Carbon's SCSS imports in this project.


The Compose configuration uses development-only authentication secrets by default. To use your own, copy `.env.example` to `.env` and set `AUTH_SECRET` and `JWT_SECRET`; each must be at least 32 characters, and they should be different. OAuth is optional and disabled unless provider credentials are configured.

```powershell
Copy-Item .env.example .env
```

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

The database data is stored in Docker volumes and survives container restarts. Stop the services with `Ctrl+C` or `docker compose down`. To intentionally remove all local database data as well, run `docker compose down -v`.

The database ports are also published on `localhost` for tools such as Bruno or database clients. From inside the app container, the Compose service names (`postgres`, `mongodb`, `redis`) are used instead.
