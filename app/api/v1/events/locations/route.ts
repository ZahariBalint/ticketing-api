import { getOptionalRequestUser } from "@/lib/auth-utils";
import { etagResponse, apiProblem } from "@/lib/api";
import { query } from "@/lib/db/postgres";
import { hal } from "@/lib/utils/halBuilder";

export async function GET(request: Request) {
  try {
    const user = await getOptionalRequestUser(request);
    const showAll = user?.role === "ROLE_ADMIN";
    const result = await query<{ location: string }>(
      `SELECT DISTINCT location
       FROM events
       WHERE $1::boolean OR status IN ('PUBLISHED', 'COMPLETED')
       ORDER BY location ASC`,
      [showAll],
    );
    const body = hal(
      { locations: result.rows.map((row) => row.location) },
      { self: { href: "/api/v1/events/locations" }, collection: { href: "/api/v1/events" } },
    );
    const response = etagResponse(request, body, "postgres");
    if (user) response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function HEAD(request: Request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
