import { NextResponse, type NextRequest } from "next/server";
import { problem } from "@/lib/utils/rfc9457Builder";

const API_ROUTES: Array<{ path: RegExp; methods: string[] }> = [
  { path: /^\/api\/v1\/?$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/v1\/auth\/(?:login|register)$/, methods: ["POST"] },
  { path: /^\/api\/v1\/auth\/(?:me|token)$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/v1\/events$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/v1\/events\/[^/]+$/, methods: ["GET", "HEAD", "PUT", "PATCH", "DELETE"] },
  { path: /^\/api\/v1\/events\/[^/]+\/applications$/, methods: ["POST"] },
  {
    path: /^\/api\/v1\/events\/[^/]+\/applications\/[^/]+$/,
    methods: ["PATCH", "DELETE"],
  },
  { path: /^\/api\/v1\/events\/[^/]+\/reviews$/, methods: ["GET", "HEAD", "POST"] },
  { path: /^\/api\/v1\/performers\/me\/applications$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/v1\/admin\/applications$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/v1\/admin\/applications\/[^/]+$/, methods: ["PATCH"] },
  { path: /^\/api\/v1\/admin\/storage-stats$/, methods: ["GET", "HEAD"] },
  { path: /^\/api\/v1\/reservations$/, methods: ["POST"] },
  { path: /^\/api\/v1\/reservations\/[^/]+$/, methods: ["GET", "HEAD", "DELETE"] },
  { path: /^\/api\/v1\/reservations\/[^/]+\/payment$/, methods: ["POST"] },
  { path: /^\/api\/v1\/reservations\/[^/]+\/ticket$/, methods: ["GET", "HEAD"] },
];

export function proxy(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const pathname = request.nextUrl.pathname;
  const isVersionedApiPath = pathname === "/api/v1" || pathname.startsWith("/api/v1/");
  const route = isVersionedApiPath ? findApiRoute(pathname) : undefined;
  const origin = request.headers.get("origin");
  const allowedOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter(Boolean);
  const isAllowedOrigin = origin !== null && allowedOrigins.includes(origin);

  if (request.method === "OPTIONS" && request.nextUrl.pathname.startsWith("/api/")) {
    if (isVersionedApiPath && !route) {
      const response = problem(404, "Not Found", "No API resource exists at this URI.", pathname);
      applyHeaders(response, request, origin, isAllowedOrigin, undefined, requestId);
      return response;
    }
    const response = new NextResponse(null, { status: 204 });
    if (route) response.headers.set("Allow", getAllowedMethods(route).join(", "));
    applyHeaders(response, request, origin, isAllowedOrigin, undefined, requestId);
    return response;
  }

  if (isVersionedApiPath) {
    if (!route) {
      const response = problem(404, "Not Found", "No API resource exists at this URI.", pathname);
      applyHeaders(response, request, origin, isAllowedOrigin, undefined, requestId);
      return response;
    }

    const methods = getAllowedMethods(route);
    if (!methods.includes(request.method)) {
      const response = problem(
        405,
        "Method Not Allowed",
        "This HTTP method is not supported for the requested resource.",
        pathname,
      );
      response.headers.set("Allow", methods.join(", "));
      applyHeaders(response, request, origin, isAllowedOrigin, undefined, requestId);
      return response;
    }
  }

  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.set("x-request-id", requestId);
  const nonce = btoa(crypto.randomUUID());
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://images.unsplash.com",
    "font-src https://fonts.gstatic.com",
    "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join("; ");
  forwardedHeaders.set("x-request-start", String(Date.now()));
  forwardedHeaders.set("x-nonce", nonce);
  forwardedHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: forwardedHeaders } });
  applyHeaders(response, request, origin, isAllowedOrigin, csp, requestId);
  return response;
}

function findApiRoute(pathname: string) {
  return API_ROUTES.find(({ path }) => path.test(pathname));
}

function getAllowedMethods(route: (typeof API_ROUTES)[number]) {
  const methods = [...route.methods];
  if (route.methods.includes("GET") && !methods.includes("HEAD")) methods.push("HEAD");
  if (!methods.includes("OPTIONS")) methods.push("OPTIONS");
  return methods;
}

function applyHeaders(
  response: NextResponse | Response,
  request: NextRequest,
  origin: string | null,
  isAllowedOrigin: boolean,
  csp?: string,
  requestId?: string,
) {
  if (requestId) response.headers.set("X-Request-ID", requestId);
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const vary = response.headers
      .get("Vary")
      ?.split(",")
      .map((value) => value.trim());
    if (!vary?.some((value) => value.toLowerCase() === "origin")) {
      response.headers.set("Vary", vary?.length ? [...vary, "Origin"].join(", ") : "Origin");
    }
    const route =
      request.nextUrl.pathname === "/api/v1" || request.nextUrl.pathname.startsWith("/api/v1/")
        ? findApiRoute(request.nextUrl.pathname)
        : undefined;
    const allowedMethods = route
      ? getAllowedMethods(route)
      : ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
    response.headers.set("Access-Control-Allow-Methods", allowedMethods.join(", "));
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Accept, Authorization, Content-Type, If-None-Match",
    );
    response.headers.set(
      "Access-Control-Expose-Headers",
      "ETag, Link, Location, Retry-After, X-Cache, X-Data-Source, X-RateLimit-Limit, X-RateLimit-Remaining, X-Request-ID, X-Response-Time-Ms",
    );
    response.headers.set("Access-Control-Max-Age", "600");
    if (origin && isAllowedOrigin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
    }
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), geolocation=(), microphone=()");
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  if (
    process.env.NODE_ENV === "production" &&
    (request.nextUrl.protocol === "https:" || forwardedProtocol === "https")
  ) {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  response.headers.set(
    "Content-Security-Policy",
    csp || "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
