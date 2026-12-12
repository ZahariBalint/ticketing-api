import { Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, emptyResponse, etagResponse, parseJson } from "@/lib/api";
import { getMongoDb, updateEventDetails } from "@/lib/db/mongodb";
import { acquireTicketLock, query, transaction } from "@/lib/db/postgres";
import { getOptionalRequestUser, requireRole } from "@/lib/auth-utils";
import { writeDecisionLog } from "@/lib/db/decision-log";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";
import {
  invalidatePublicEventCache,
  publicEventItemCacheKey,
  readPublicEventCache,
  writePublicEventCache,
} from "@/lib/cache/public-events";

type RouteContext = { params: Promise<{ id: string }> };
const idSchema = z.string().regex(/^\d+$/);
const patchSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    location: z.string().trim().min(2).max(255).optional(),
    startTime: z.string().datetime().optional(),
    endTime: z.string().datetime().optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]).optional(),
    description: z.string().max(10000).nullable().optional(),
    ticketTypes: z
      .array(
        z.object({
          id: z.number().int().positive().optional(),
          name: z.string().trim().min(1).max(50),
          price: z.number().finite().min(0),
          totalQuantity: z.number().int().positive(),
        }),
      )
      .min(1)
      .max(20)
      .optional(),
  })
  .strict();

async function findEvent(id: string) {
  const result = await query(
    `SELECT e.id, e.title, e.location, e.image_id AS "imageId",
            e.image_url AS "imageUrl", e.image_alt AS "imageAlt",
            e.image_author AS "imageAuthor", e.image_author_url AS "imageAuthorUrl",
            e.image_page_url AS "imagePageUrl", e.start_time AS "startTime",
            e.end_time AS "endTime", e.status, e.created_at AS "createdAt",
            COALESCE(
              json_agg(json_build_object(
                'id', t.id, 'name', t.name, 'price', t.price,
                'totalQuantity', t.total_quantity, 'availableQuantity', t.available_quantity
              )) FILTER (WHERE t.id IS NOT NULL),
              '[]'
            ) AS "ticketTypes"
     FROM events e
     LEFT JOIN ticket_types t ON t.event_id = e.id
     WHERE e.id = $1
     GROUP BY e.id`,
    [id],
  );
  return result.rows[0];
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const user = await getOptionalRequestUser(request);
    let cacheStatus: "HIT" | "MISS" | "BYPASS" = "BYPASS";
    if (!user) {
      const cached = await readPublicEventCache<unknown>(publicEventItemCacheKey(id));
      cacheStatus = cached.status;
      if (cached.value !== null) {
        const response = etagResponse(request, cached.value, "redis-cache");
        response.headers.set("X-Cache", cached.status);
        return response;
      }
    }
    const event = await findEvent(id);
    if (
      !event ||
      (!["PUBLISHED", "COMPLETED"].includes(event.status) && user?.role !== "ROLE_ADMIN")
    ) {
      throw new ApiError(404, "Event not found", "No visible event exists with this ID.");
    }
    const details = await (
      await getMongoDb()
    )
      .collection("event_details")
      .findOne({ eventId: Long.fromString(id) });
    const links = {
      self: { href: `/api/v1/events/${id}` },
      collection: { href: "/api/v1/events" },
      reviews: { href: `/api/v1/events/${id}/reviews` },
      ...(event.status === "PUBLISHED" && user?.role === "ROLE_USER"
        ? { reserve: { href: "/api/v1/reservations", method: "POST" } }
        : {}),
      ...(event.status === "PUBLISHED" && user?.role === "ROLE_PERFORMER"
        ? { apply: { href: `/api/v1/events/${id}/applications`, method: "POST" } }
        : {}),
      ...(user?.role === "ROLE_ADMIN"
        ? { edit: { href: `/api/v1/events/${id}`, method: "PATCH" } }
        : {}),
    };
    const body = hal({ ...event, description: details?.description || "" }, links);
    if (!user) await writePublicEventCache(publicEventItemCacheKey(id), body);
    const response = etagResponse(
      request,
      body,
      "postgres+mongo",
      user ? "private, no-store" : "public, max-age=0, must-revalidate",
    );
    if (user) {
      response.headers.set("Cache-Control", "private, no-store");
    } else {
      response.headers.set("X-Cache", cacheStatus);
    }
    return response;
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function HEAD(request: Request, context: RouteContext) {
  const response = await GET(request, context);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const user = await requireRole(request, ["ROLE_ADMIN"]);
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const body = await parseJson(request);
    const parsed = z
      .object({
        title: z.string().trim().min(2).max(200),
        location: z.string().trim().min(2).max(255),
        startTime: z.string().datetime(),
        endTime: z.string().datetime(),
        status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]),
      })
      .safeParse(body);
    if (!parsed.success)
      throw new ApiError(
        422,
        "Validation failed",
        "Provide all event fields to replace the resource.",
        { errors: parsed.error.flatten().fieldErrors },
      );
    if (new Date(parsed.data.endTime) <= new Date(parsed.data.startTime)) {
      throw new ApiError(
        422,
        "Invalid event time",
        "The event end time must be after its start time.",
      );
    }
    const updated = await transaction(async (client) => {
      const result = await client.query(
        `UPDATE events SET title = $2, location = $3, start_time = $4, end_time = $5, status = $6
         WHERE id = $1
         RETURNING id, title, location, start_time AS "startTime", end_time AS "endTime", status`,
        [
          id,
          parsed.data.title,
          parsed.data.location,
          parsed.data.startTime,
          parsed.data.endTime,
          parsed.data.status,
        ],
      );
      if (!result.rowCount)
        throw new ApiError(404, "Event not found", "No event exists with this ID.");
      await writeDecisionLog(client, request, {
        action: "event.updated",
        entityType: "event",
        entityId: id,
        actorId: user.id,
        details: { fields: Object.keys(parsed.data) },
      });
      return result;
    });
    await invalidatePublicEventCache(id);
    return apiResponse(
      request,
      hal(updated.rows[0], { self: { href: `/api/v1/events/${id}` } }),
      200,
      "postgres",
      {
        Location: `/api/v1/events/${id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireRole(request, ["ROLE_ADMIN"]);
    if (
      !request.headers.get("content-type")?.toLowerCase().startsWith("application/merge-patch+json")
    ) {
      throw new ApiError(
        415,
        "Unsupported Media Type",
        "Use Content-Type: application/merge-patch+json.",
      );
    }
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    const patch = await parseJson(request);
    const parsedPatch = patchSchema.safeParse(patch);
    if (!parsedPatch.success || !Object.keys(parsedPatch.data || {}).length) {
      throw new ApiError(
        422,
        "Validation failed",
        "The merge patch must contain valid event fields.",
        {
          errors: parsedPatch.success ? undefined : parsedPatch.error.flatten().fieldErrors,
        },
      );
    }
    const updated = await transaction(async (client) => {
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('ticketing:event-edit:' || $1::text, 0))",
        [id],
      );
      const currentEvent = await client.query(
        `SELECT title, location, start_time AS "startTime", end_time AS "endTime", status
         FROM events WHERE id = $1`,
        [id],
      );
      if (!currentEvent.rowCount)
        throw new ApiError(404, "Event not found", "No event exists with this ID.");
      const merged = { ...currentEvent.rows[0], ...parsedPatch.data };
      const startTime = parsedPatch.data.startTime ?? currentEvent.rows[0].startTime;
      const endTime = parsedPatch.data.endTime ?? currentEvent.rows[0].endTime;
      if (!startTime || !endTime || new Date(String(endTime)) <= new Date(String(startTime))) {
        throw new ApiError(
          422,
          "Invalid event time",
          "The event end time must be after its start time.",
        );
      }

      const ticketIds = await client.query(
        "SELECT id FROM ticket_types WHERE event_id = $1 ORDER BY id",
        [id],
      );
      if (parsedPatch.data.ticketTypes) {
        for (const ticket of ticketIds.rows) {
          await acquireTicketLock(client, ticket.id);
        }
      }

      const currentTicketTypes = parsedPatch.data.ticketTypes
        ? await client.query(
            `SELECT id, name, price, total_quantity AS "totalQuantity",
                    available_quantity AS "availableQuantity"
             FROM ticket_types WHERE event_id = $1 ORDER BY id FOR UPDATE`,
            [id],
          )
        : { rows: [] };

      const updatedEvent = await client.query(
        `UPDATE events SET title = $2, location = $3, start_time = $4, end_time = $5, status = $6
         WHERE id = $1
         RETURNING id, title, location, start_time AS "startTime", end_time AS "endTime", status`,
        [id, merged.title, merged.location, startTime, endTime, merged.status],
      );
      if (!updatedEvent.rowCount)
        throw new ApiError(404, "Event not found", "No event exists with this ID.");

      if (parsedPatch.data.ticketTypes) {
        const existingById = new Map(
          currentTicketTypes.rows.map((ticket) => [String(ticket.id), ticket]),
        );
        const suppliedIds = new Set(
          parsedPatch.data.ticketTypes
            .filter((ticket) => ticket.id !== undefined)
            .map((ticket) => String(ticket.id)),
        );
        if (
          suppliedIds.size !==
          parsedPatch.data.ticketTypes.filter((ticket) => ticket.id !== undefined).length
        ) {
          throw new ApiError(422, "Duplicate ticket type", "Ticket type IDs must be unique.");
        }
        for (const ticketId of suppliedIds) {
          if (!existingById.has(ticketId)) {
            throw new ApiError(
              422,
              "Invalid ticket type",
              "Every existing ticket type must belong to this event.",
            );
          }
        }

        for (const existingTicket of currentTicketTypes.rows) {
          if (suppliedIds.has(String(existingTicket.id))) continue;
          const references = await client.query(
            "SELECT EXISTS (SELECT 1 FROM reservations WHERE ticket_type_id = $1) AS referenced",
            [existingTicket.id],
          );
          if (references.rows[0].referenced) {
            throw new ApiError(
              409,
              "Ticket type has reservations",
              `The "${existingTicket.name}" ticket type cannot be removed because reservations reference it.`,
            );
          }
          await client.query("DELETE FROM ticket_types WHERE id = $1 AND event_id = $2", [
            existingTicket.id,
            id,
          ]);
        }

        for (const ticket of parsedPatch.data.ticketTypes) {
          if (ticket.id === undefined) {
            await client.query(
              `INSERT INTO ticket_types (event_id, name, price, total_quantity, available_quantity)
               VALUES ($1, $2, $3, $4, $4)`,
              [id, ticket.name, ticket.price, ticket.totalQuantity],
            );
            continue;
          }
          const existingTicket = existingById.get(String(ticket.id));
          if (!existingTicket) continue;
          const reservedQuantity =
            Number(existingTicket.totalQuantity) - Number(existingTicket.availableQuantity);
          if (ticket.totalQuantity < reservedQuantity) {
            throw new ApiError(
              409,
              "Ticket quantity is below reserved quantity",
              `The "${existingTicket.name}" ticket type has ${reservedQuantity} reserved or sold tickets.`,
            );
          }
          await client.query(
            `UPDATE ticket_types
             SET name = $3, price = $4, total_quantity = $5, available_quantity = $6
             WHERE id = $1 AND event_id = $2`,
            [
              ticket.id,
              id,
              ticket.name,
              ticket.price,
              ticket.totalQuantity,
              ticket.totalQuantity - reservedQuantity,
            ],
          );
        }
      }

      await writeDecisionLog(client, request, {
        action: "event.updated",
        entityType: "event",
        entityId: id,
        actorId: user.id,
        details: { fields: Object.keys(parsedPatch.data) },
      });
      return updatedEvent;
    });
    await invalidatePublicEventCache(id);
    if (Object.prototype.hasOwnProperty.call(parsedPatch.data, "description")) {
      const description = parsedPatch.data.description;
      if (description === null) {
        await updateEventDetails(Long.fromString(id), { $unset: { description: "" } });
      } else {
        await updateEventDetails(Long.fromString(id), { $set: { description } });
      }
    }
    return apiResponse(
      request,
      hal(updated.rows[0], { self: { href: `/api/v1/events/${id}` } }),
      200,
      "postgres+mongo",
      {
        Location: `/api/v1/events/${id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = await requireRole(request, ["ROLE_ADMIN"]);
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
    let result;
    try {
      result = await transaction(async (client) => {
        const deleted = await client.query("DELETE FROM events WHERE id = $1", [id]);
        if (deleted.rowCount) {
          await writeDecisionLog(client, request, {
            action: "event.deleted",
            entityType: "event",
            entityId: id,
            actorId: user.id,
          });
        }
        return deleted;
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23503"
      ) {
        throw new ApiError(
          409,
          "Event has reservations",
          "An event with ticket reservations cannot be deleted.",
        );
      }
      throw error;
    }
    if (!result.rowCount)
      throw new ApiError(404, "Event not found", "No event exists with this ID.");
    await invalidatePublicEventCache(id);
    await (
      await getMongoDb()
    )
      .collection("event_details")
      .deleteOne({ eventId: Long.fromString(id) });
    return emptyResponse(request, 204, { Location: `/api/v1/events/${id}` }, "postgres+mongo");
  } catch (error) {
    return apiProblem(request, error);
  }
}
