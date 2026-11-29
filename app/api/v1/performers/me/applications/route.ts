import { apiProblem, apiResponse } from "@/lib/api";
import { requireRole } from "@/lib/auth-utils";
import { query } from "@/lib/db/postgres";
import { hal } from "@/lib/utils/halBuilder";

export async function GET(request: Request) {
  try {
    const user = await requireRole(request, ["ROLE_PERFORMER"]);
    const result = await query(
      `SELECT a.id, a.event_id AS "eventId", a.stage_name AS "stageName", a.genre,
              a.requested_fee AS "requestedFee", a.status, a.applied_at AS "appliedAt",
              e.title AS "eventTitle", e.location, e.start_time AS "startTime"
       FROM event_applications a
       JOIN events e ON e.id = a.event_id
       WHERE a.performer_id = $1
       ORDER BY a.applied_at DESC`,
      [user.id],
    );
    return apiResponse(
      request,
      hal(
        { applications: result.rows },
        {
          self: { href: "/api/v1/performers/me/applications" },
          collection: { href: "/api/v1/events" },
        },
      ),
      200,
      "postgres",
      {
        "Content-Type": "application/hal+json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
