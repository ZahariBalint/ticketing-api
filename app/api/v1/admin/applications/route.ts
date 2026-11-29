import { Long } from "mongodb";
import { apiProblem, apiResponse } from "@/lib/api";
import { requireRole } from "@/lib/auth-utils";
import { getMongoDb } from "@/lib/db/mongodb";
import { query } from "@/lib/db/postgres";
import { hal } from "@/lib/utils/halBuilder";

export async function GET(request: Request) {
  try {
    await requireRole(request, ["ROLE_ADMIN"]);
    const result = await query(
      `SELECT a.id, a.event_id AS "eventId", a.performer_id AS "performerId",
              a.stage_name AS "stageName", a.genre, a.requested_fee AS "requestedFee",
              a.status, a.applied_at AS "appliedAt", e.title AS "eventTitle",
              u.user_email AS "performerEmail"
       FROM event_applications a
       JOIN events e ON e.id = a.event_id
       JOIN users u ON u.id = a.performer_id
       ORDER BY CASE a.status WHEN 'PENDING' THEN 0 ELSE 1 END, a.applied_at DESC`,
    );
    const db = await getMongoDb();
    const ids = [...new Set(result.rows.map((row) => String(row.eventId)))];
    const details = ids.length
      ? await db
          .collection("event_details")
          .find({ eventId: { $in: ids.map((id) => Long.fromString(id)) } })
          .toArray()
      : [];
    const riderByEvent = new Map<string, Record<string, unknown>>(
      details.map((detail) => [String(detail.eventId), detail.riders || {}] as const),
    );
    const applications = result.rows.map((row) => ({
      ...row,
      technicalRider: riderByEvent.get(String(row.eventId))?.[String(row.performerId)] || {},
      _links: {
        self: { href: `/api/v1/admin/applications/${row.id}` },
        event: { href: `/api/v1/events/${row.eventId}` },
      },
    }));
    return apiResponse(
      request,
      hal({ applications }, { self: { href: "/api/v1/admin/applications" } }),
      200,
      "postgres+mongo",
      {
        "Content-Type": "application/hal+json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
