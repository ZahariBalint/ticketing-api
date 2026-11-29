# ticketing-api
A RESTful Ticketing API built for a Data Management &amp;amp; Web API university course, featuring HATEOAS (RMM Level 3), hybrid storage (PostgreSQL, MongoDB, Redis), and RFC-compliant standards.

## Local Docker setup

Install and start Docker Desktop, then from the repository root run:

```powershell
docker compose up --build
```

Compose starts PostgreSQL, MongoDB, Redis, the reservation-expiry worker, and the Next.js app. Open [http://localhost:3000](http://localhost:3000). The API root is [http://localhost:3000/api/v1](http://localhost:3000/api/v1).

The Compose configuration uses development-only authentication secrets by default. To use your own, copy `.env.example` to `.env` and set `AUTH_SECRET` and `JWT_SECRET`; each must be at least 32 characters, and they should be different. OAuth is optional and disabled unless provider credentials are configured.

```powershell
Copy-Item .env.example .env
```

To create an event through the admin UI:

1. Register an account at `/register`.
2. Promote that account to admin in the local development database:

   ```powershell
   docker compose exec postgres psql -U ticketing -d ticketing -c "UPDATE users SET role = 'ROLE_ADMIN' WHERE user_email = 'your-email@example.com';"
   ```

3. Sign out and back in, then open `/admin/events/new`.

The database data is stored in Docker volumes and survives container restarts. Stop the services with `Ctrl+C` or `docker compose down`. To intentionally remove all local database data as well, run `docker compose down -v`.

The database ports are also published on `localhost` for tools such as Bruno or database clients. From inside the app container, the Compose service names (`postgres`, `mongodb`, `redis`) are used instead.
