import { Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { getMongoDb } from "@/lib/db/mongodb";
import { query } from "@/lib/db/postgres";
import { requireRole } from "@/lib/auth-utils";
import { ApiError } from "@/lib/utils/rfc9457Builder";

type RouteContext = { params: Promise<{ id: string }> };
const applicationSchema = z.object({
  stageName: z.string().trim().min(2).max(100),
  genre: z.string().trim().min(2).max(50),
  requestedFee: z.number().finite().min(0),
  technicalRider: z
    .object({
      soundSystem: z.string().max(500).optional(),
      lighting: z.string().max(500).optional(),
      stageDimensions: z.string().max(500).optional(),
      specialRequests: z.string().max(2000).optional(),
    })
    .default({}),
});

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireRole(request, ["ROLE_PERFORMER"]);
    const { id } = await context.params;
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const parsed = applicationSchema.safeParse(await parseJson(request));
    if (!parsed.success)
      throw new ApiError(422, "Validation failed", "The application details are invalid.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    const event = await query("SELECT id FROM events WHERE id = $1 AND status = 'PUBLISHED'", [id]);
    if (!event.rowCount)
      throw new ApiError(404, "Event not found", "No open event exists with this ID.");

    const result = await query(
      `INSERT INTO event_applications (event_id, performer_id, stage_name, genre, requested_fee, status)
       VALUES ($1, $2, $3, $4, $5, 'PENDING')
       RETURNING id, event_id AS "eventId", performer_id AS "performerId",
                 stage_name AS "stageName", genre, requested_fee AS "requestedFee",
                 status, applied_at AS "appliedAt"`,
      [id, user.id, parsed.data.stageName, parsed.data.genre, parsed.data.requestedFee],
    );
    const application = result.rows[0];
    try {
      const db = await getMongoDb();
      await db.collection("event_details").updateOne(
        { eventId: Long.fromString(id) },
        {
          $set: { [`riders.${user.id}`]: parsed.data.technicalRider },
          $setOnInsert: { eventId: Long.fromString(id), performers: [], technicalRider: {} },
        },
        { upsert: true },
      );
    } catch (error) {
      try {
        await query("DELETE FROM event_applications WHERE id = $1", [application.id]);
      } catch (rollbackError) {
        console.error("Could not compensate a failed MongoDB rider write:", rollbackError);
      }
      throw error;
    }

    return apiResponse(
      request,
      {
        id: application.id,
        eventId: application.eventId,
        stageName: application.stageName,
        genre: application.genre,
        requestedFee: application.requestedFee,
        status: application.status,
        appliedAt: application.appliedAt,
        _links: {
          self: { href: "/api/v1/performers/me/applications" },
          event: { href: `/api/v1/events/${id}` },
        },
      },
      201,
      "postgres+mongo",
      {
        Location: `/api/v1/events/${id}/applications/${application.id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return apiProblem(
        request,
        new ApiError(409, "Application already exists", "You have already applied to this event."),
      );
    }
    return apiProblem(request, error);
  }
}
