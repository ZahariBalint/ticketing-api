import { createHash } from "node:crypto";
import type { HalLinks } from "@/lib/types";
import { ApiError, problem } from "@/lib/utils/rfc9457Builder";

function getLinkHeader(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("_links" in body)) return;
  const links = body._links;
  if (typeof links !== "object" || links === null || Array.isArray(links)) return;

  const headerLinks: string[] = [];
  for (const [relation, value] of Object.entries(links as HalLinks)) {
    const relationLinks = Array.isArray(value) ? value : [value];
    for (const link of relationLinks) {
      if (!link || typeof link.href !== "string" || /[\u0000-\u0020<>]/.test(link.href)) continue;
      const method = link.method || "GET";
      headerLinks.push(
        `<${link.href}>; rel="${quoteLinkParameter(relation)}"; method="${quoteLinkParameter(method)}"`,
      );
    }
  }
  return headerLinks.length ? headerLinks.join(", ") : undefined;
}

function quoteLinkParameter(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function apiResponse(
  request: Request,
  body: unknown,
  status = 200,
  source = "postgres",
  headers: HeadersInit = {},
): Response {
  const responseHeaders = new Headers(headers);
  if (!responseHeaders.has("Cache-Control")) {
    responseHeaders.set("Cache-Control", "no-store");
  }
  const linkHeader = getLinkHeader(body);
  if (linkHeader && !responseHeaders.has("Link")) responseHeaders.set("Link", linkHeader);
  responseHeaders.set("X-Data-Source", source);
  responseHeaders.set(
    "X-Response-Time-Ms",
    String(Math.max(0, Date.now() - Number(request.headers.get("x-request-start") || Date.now()))),
  );
  return Response.json(body, { status, headers: responseHeaders });
}

export function apiProblem(request: Request, error: unknown): Response {
  if (error instanceof ApiError) {
    const response = problem(
      error.status,
      error.title,
      error.message,
      new URL(request.url).pathname,
      error.extensions,
    );
    response.headers.set("X-Data-Source", "none");
    response.headers.set(
      "X-Response-Time-Ms",
      String(
        Math.max(0, Date.now() - Number(request.headers.get("x-request-start") || Date.now())),
      ),
    );
    return response;
  }

  console.error("Unhandled API request error:", error);
  const response = problem(
    500,
    "Internal Server Error",
    "The request could not be completed due to an unexpected server error.",
    new URL(request.url).pathname,
  );
  response.headers.set("X-Data-Source", "none");
  response.headers.set(
    "X-Response-Time-Ms",
    String(Math.max(0, Date.now() - Number(request.headers.get("x-request-start") || Date.now()))),
  );
  return response;
}

export function emptyResponse(
  request: Request,
  status = 204,
  headers: HeadersInit = {},
  source = "none",
): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("X-Data-Source", source);
  responseHeaders.set(
    "X-Response-Time-Ms",
    String(Math.max(0, Date.now() - Number(request.headers.get("x-request-start") || Date.now()))),
  );
  return new Response(null, { status, headers: responseHeaders });
}

export function etagResponse(
  request: Request,
  body: unknown,
  source: string,
  cacheControl = "public, max-age=0, must-revalidate",
): Response {
  const serialized = JSON.stringify(body);
  const etag = `"${createHash("sha256").update(serialized).digest("hex")}"`;
  const headers = new Headers({
    ETag: etag,
    "Cache-Control": cacheControl,
    "Content-Type": "application/hal+json; charset=utf-8",
    "X-Data-Source": source,
    "X-Response-Time-Ms": String(
      Math.max(0, Date.now() - Number(request.headers.get("x-request-start") || Date.now())),
    ),
  });
  const linkHeader = getLinkHeader(body);
  if (linkHeader) headers.set("Link", linkHeader);
  const validators = request.headers
    .get("if-none-match")
    ?.split(/\s*,\s*/)
    .map((value) => value.replace(/^W\//, ""));
  if (validators?.includes("*") || validators?.includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(serialized, { headers });
}

export async function parseJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Invalid JSON", "The request body must contain valid JSON.");
  }
}
