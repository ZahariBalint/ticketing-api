import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigin = process.env.CORS_ORIGIN || request.nextUrl.origin;
  const isAllowedOrigin = !origin || origin === allowedOrigin;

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
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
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
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, If-None-Match",
    );
    response.headers.set(
      "Access-Control-Expose-Headers",
      "ETag, Location, X-Data-Source, X-Response-Time-Ms",
    );
    response.headers.set("Access-Control-Max-Age", "600");
    if (origin && isAllowedOrigin) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Vary", "Origin");
    }
  }
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Content-Security-Policy",
    csp || "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
