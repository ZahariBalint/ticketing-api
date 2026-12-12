import { apiProblem, apiResponse } from "@/lib/api";
import { getOptionalRequestUser } from "@/lib/auth-utils";
import type { HalLinks } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const user = await getOptionalRequestUser(request);
    const links: HalLinks = {
      self: { href: "/api/v1" },
      collection: { href: "/api/v1/events", title: "Events" },
      locations: { href: "/api/v1/events/locations", title: "Event locations" },
      "service-desc": { href: "/openapi.yaml", type: "text/yaml" },
      "service-doc": { href: "/api-docs" },
      register: { href: "/api/v1/auth/register", method: "POST" },
      login: { href: "/api/v1/auth/login", method: "POST" },
    };
    if (user?.role === "ROLE_PERFORMER") {
      links["my-applications"] = { href: "/api/v1/performers/me/applications" };
    }
    if (user?.role === "ROLE_ADMIN") {
      links["admin-applications"] = { href: "/api/v1/admin/applications" };
      links["storage-stats"] = { href: "/api/v1/admin/storage-stats" };
    }
    return apiResponse(
      request,
      {
        _links: links,
        service: "Next.js Ticketing REST API",
        version: "1.0.0",
        ...(user ? { currentUser: { email: user.email, role: user.role } } : {}),
      },
      200,
      "none",
      { "Content-Type": "application/hal+json; charset=utf-8", "Cache-Control": "no-store" },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function HEAD(request: Request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}
