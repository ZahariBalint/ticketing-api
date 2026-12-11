import { Int32, Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { getMongoDb } from "@/lib/db/mongodb";
import { requireRole } from "@/lib/auth-utils";
import { query } from "@/lib/db/postgres";
import { ApiError } from "@/lib/utils/rfc9457Builder";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const event = await query("SELECT 1 FROM events WHERE id = $1", [id]);
    if (!event.rowCount)
      throw new ApiError(404, "Event not found", "No event exists with this ID.");
    const reviews = await (
      await getMongoDb()
    )
      .collection("reviews")
      .find({ eventId: Long.fromString(id) })
      .sort({ createdAt: -1 })
      .toArray();
    return apiResponse(
      request,
      {
        reviews: reviews.map(({ _id, eventId, userId, ...review }) => ({
          ...review,
          id: _id.toString(),
          eventId: eventId.toString(),
          userId: userId.toString(),
        })),
        _links: {
          self: { href: `/api/v1/events/${id}/reviews` },
          event: { href: `/api/v1/events/${id}` },
        },
      },
      200,
      "postgres+mongo",
      {
        "Content-Type": "application/hal+json; charset=utf-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireRole(request, ["ROLE_USER", "ROLE_PERFORMER"]);
    const { id } = await context.params;
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const parsed = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(2).max(2000),
      })
      .safeParse(await parseJson(request));
    if (!parsed.success)
      throw new ApiError(422, "Validation failed", "Provide a rating from 1 to 5 and a comment.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    const eligibility =
      user.role === "ROLE_USER"
        ? await query(
            `SELECT 1 FROM reservations r
             JOIN ticket_types t ON t.id = r.ticket_type_id
             JOIN events e ON e.id = t.event_id
             WHERE r.user_id = $1 AND e.id = $2 AND r.status = 'CONFIRMED'
               AND e.status = 'COMPLETED' LIMIT 1`,
            [user.id, id],
          )
        : await query(
            `SELECT 1 FROM event_applications a
             JOIN events e ON e.id = a.event_id
             WHERE a.performer_id = $1 AND e.id = $2 AND a.status = 'APPROVED'
               AND e.status = 'COMPLETED' LIMIT 1`,
            [user.id, id],
          );
    if (!eligibility.rowCount)
      throw new ApiError(
        403,
        "Review not allowed",
        "A confirmed reservation or an approved performer application is required to review a completed event.",
      );

    const db = await getMongoDb();
    await db.collection("reviews").createIndex({ eventId: 1, userId: 1 }, { unique: true });
    const inserted = await db.collection("reviews").insertOne({
      eventId: Long.fromString(id),
      userId: Long.fromNumber(user.id),
      userName: user.name,
      rating: new Int32(parsed.data.rating),
      comment: parsed.data.comment,
      createdAt: new Date(),
    });
    return apiResponse(
      request,
      {
        id: inserted.insertedId.toString(),
        eventId: id,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
        _links: {
          self: { href: `/api/v1/events/${id}/reviews` },
          event: { href: `/api/v1/events/${id}` },
        },
      },
      201,
      "mongo+postgres",
      {
        Location: `/api/v1/events/${id}/reviews`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return apiProblem(
        request,
        new ApiError(409, "Review already exists", "You have already reviewed this event."),
      );
    }
    return apiProblem(request, error);
  }
}
