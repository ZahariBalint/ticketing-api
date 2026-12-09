import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter(Boolean);
  const isAllowedOrigin = origin !== null && allowedOrigins.includes(origin);

  if (request.method === "OPTIONS" && request.nextUrl.pathname.startsWith("/api/")) {
    const response = new NextResponse(null, { status: 204 });
    applyHeaders(response, request, origin, isAllowedOrigin);
    return response;
  }

  const forwardedHeaders = new Headers(request.headers);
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
  applyHeaders(response, request, origin, isAllowedOrigin, csp);
  return response;
}

function applyHeaders(
  response: NextResponse,
  request: NextRequest,
  origin: string | null,
  isAllowedOrigin: boolean,
  csp?: string,
) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const vary = response.headers
      .get("Vary")
      ?.split(",")
      .map((value) => value.trim());
    if (!vary?.some((value) => value.toLowerCase() === "origin")) {
      response.headers.set("Vary", vary?.length ? [...vary, "Origin"].join(", ") : "Origin");
    }
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Accept, Authorization, Content-Type, If-None-Match",
    );
    response.headers.set(
      "Access-Control-Expose-Headers",
      "ETag, Location, X-Data-Source, X-Response-Time-Ms",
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
