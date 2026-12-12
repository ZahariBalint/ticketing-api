# Changelog

## 1.6.0

- Added Redis rate limits, PostgreSQL fencing tokens, MongoDB schema validation and OCC, transactional decision logs, and retryable cache invalidation.

## 1.5.0

- Added a paginated event catalog with date and location filters, sortable event statuses, and three-event homepage previews.
- Automatically mark published events as completed after their end time.

## 1.4.4

- Reworked event detail layout with Carbon Grid and restricted the HATEOAS inspector to admins.
- Mirrored HAL links into HTTP Link headers and exposed them through CORS.

## 1.4.3

- Added public event caching, cache metrics, query indexes, and Location headers for resource changes.
- Removed the local Caddy proxy and exposed the Next.js app directly over HTTP/1.1.

## 1.4.2

- Allowed approved performers to review completed events they performed at.

## 1.4.1

- Documented REST constraints and completed the OpenAPI and Swagger UI documentation.
- Added conditional GET coverage, cache directives, and RFC 9457 responses for unknown API routes and methods.

## 1.4.0

- Removed Google and Facebook sign-in; authentication now uses email and password only.

## 1.3.0

- Added persistent Unsplash event images with long-lived Next.js image caching.

## 1.2.0

- Added local HTTP/2 over TLS through Caddy, tightened CORS, and restricted fonts to Google Fonts with CSP.

## 1.1.1

- Added Bruno examples for DELETE, HEAD, OPTIONS, and PUT requests.

## 1.1.0

- Added admin event editing and support for multiple ticket types per event.
- Added performer editing and deletion of applications while they are pending admin review.

## 1.0.0

- Initial release of the ticketing API with event management, performer applications, and ticket reservations.
