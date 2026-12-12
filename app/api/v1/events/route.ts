import { Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, etagResponse, parseJson } from "@/lib/api";
import { ensureEventDetails, getMongoDb, updateEventDetails } from "@/lib/db/mongodb";
import { query, transaction } from "@/lib/db/postgres";
import { getOptionalRequestUser, requireRole } from "@/lib/auth-utils";
import { writeDecisionLog } from "@/lib/db/decision-log";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";
import { findUnsplashEventImage } from "@/lib/unsplash";
import {
  PUBLIC_EVENT_LIST_CACHE_KEY,
  invalidatePublicEventCache,
  readPublicEventCache,
  writePublicEventCache,
} from "@/lib/cache/public-events";

const ticketSchema = z.object({
  name: z.string().trim().min(1).max(50),
  price: z.number().finite().min(0),
  totalQuantity: z.number().int().positive(),
});

const eventSchema = z.object({
  title: z.string().trim().min(2).max(200),
  location: z.string().trim().min(2).max(255),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"]).default("DRAFT"),
  ticketTypes: z.array(ticketSchema).min(1).max(20),
  description: z.string().max(10000).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await getOptionalRequestUser(request);
    const showAll = user?.role === "ROLE_ADMIN";
    const url = new URL(request.url);
    const searchParams = url.searchParams;
    const startDate = parseDate(searchParams.get("startDate"), "startDate");
    const endDate = parseDate(searchParams.get("endDate"), "endDate");
    const location = searchParams.get("location")?.trim() || null;
    const sort = searchParams.get("sort") || "upcoming";
    const upcomingOnly = parseBoolean(searchParams.get("upcomingOnly"), "upcomingOnly");
    const paginationRequested = searchParams.has("page") || searchParams.has("limit");
    const page = parsePositiveInteger(searchParams.get("page"), 1, "page");
    const pageSize = paginationRequested
      ? parsePositiveInteger(searchParams.get("limit"), 12, "limit", 100)
      : null;

    if (sort !== "upcoming" && sort !== "completed") {
      throw new ApiError(400, "Invalid sort order", "Sort must be upcoming or completed.");
    }
    if (startDate && endDate && startDate > endDate) {
      throw new ApiError(400, "Invalid date range", "startDate must be on or before endDate.");
    }

    const offset = pageSize === null ? 0 : (page - 1) * pageSize;
    if (!Number.isSafeInteger(offset) || offset > 2147483647) {
      throw new ApiError(400, "Invalid page", "The requested page is outside the supported range.");
    }
    let cacheStatus: "HIT" | "MISS" | "BYPASS" = "BYPASS";
    if (!user && searchParams.size === 0) {
      const cached = await readPublicEventCache<unknown>(PUBLIC_EVENT_LIST_CACHE_KEY);
      cacheStatus = cached.status;
      if (cached.value !== null) {
        const response = etagResponse(request, cached.value, "redis-cache");
        response.headers.set("X-Cache", cached.status);
        return response;
      }
    }

    const filters = [showAll, upcomingOnly, startDate, endDate, location];
    const [result, countResult] = await Promise.all([
      query(
        `SELECT e.id, e.title, e.location, e.image_id AS "imageId",
              e.image_url AS "imageUrl", e.image_alt AS "imageAlt",
              e.image_author AS "imageAuthor", e.image_author_url AS "imageAuthorUrl",
              e.image_page_url AS "imagePageUrl", e.start_time AS "startTime",
              e.end_time AS "endTime", e.status,
              COALESCE(
                json_agg(json_build_object(
                  'id', t.id, 'name', t.name, 'price', t.price,
                  'availableQuantity', t.available_quantity
                )) FILTER (WHERE t.id IS NOT NULL),
                '[]'
              ) AS "ticketTypes"
       FROM events e
       LEFT JOIN ticket_types t ON t.event_id = e.id
       WHERE ($1::boolean OR e.status IN ('PUBLISHED', 'COMPLETED'))
         AND (NOT $2::boolean OR (e.status = 'PUBLISHED' AND e.start_time >= CURRENT_TIMESTAMP))
         AND ($3::date IS NULL OR e.start_time >= $3::date)
         AND ($4::date IS NULL OR e.start_time < ($4::date + INTERVAL '1 day'))
         AND ($5::text IS NULL OR e.location = $5)
       GROUP BY e.id
       ORDER BY CASE
                  WHEN $6::text = 'upcoming' AND e.status = 'PUBLISHED'
                       AND e.start_time >= CURRENT_TIMESTAMP THEN 0
                  WHEN $6::text = 'upcoming' AND e.status = 'COMPLETED' THEN 1
                  WHEN $6::text = 'completed' AND e.status = 'COMPLETED' THEN 0
                  WHEN $6::text = 'completed' AND e.status = 'PUBLISHED'
                       AND e.start_time >= CURRENT_TIMESTAMP THEN 1
                  WHEN e.status = 'PUBLISHED' THEN 2
                  ELSE 3
                END,
                e.start_time ASC
       LIMIT $7::integer OFFSET $8::integer`,
        [...filters, sort, pageSize, offset],
      ),
      query(
        `SELECT COUNT(*)::integer AS count
         FROM events e
         WHERE ($1::boolean OR e.status IN ('PUBLISHED', 'COMPLETED'))
           AND (NOT $2::boolean OR (e.status = 'PUBLISHED' AND e.start_time >= CURRENT_TIMESTAMP))
           AND ($3::date IS NULL OR e.start_time >= $3::date)
           AND ($4::date IS NULL OR e.start_time < ($4::date + INTERVAL '1 day'))
           AND ($5::text IS NULL OR e.location = $5)`,
        filters,
      ),
    ]);
    const events = result.rows.map((event) =>
      hal(event, {
        self: { href: `/api/v1/events/${event.id}` },
        item: { href: `/api/v1/events/${event.id}` },
      }),
    );
    const pagination =
      pageSize === null
        ? {}
        : {
            page,
            pageSize,
            totalPages: Math.ceil(countResult.rows[0].count / pageSize),
          };
    const body = hal(
      {
        count: countResult.rows[0].count,
        events,
        ...pagination,
      },
      {
        self: { href: `${url.pathname}${url.search}` },
        collection: { href: "/api/v1/events" },
      },
    );
    if (!user && searchParams.size === 0)
      await writePublicEventCache(PUBLIC_EVENT_LIST_CACHE_KEY, body);
    const response = etagResponse(request, body, "postgres", "public, max-age=0, must-revalidate");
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

function parseDate(value: string | null, name: string): string | null {
  if (value === null || value === "") return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new ApiError(400, "Invalid date", `${name} must be a valid date in YYYY-MM-DD format.`);
  }
  return value;
}

function parseBoolean(value: string | null, name: string): boolean {
  if (value === null || value === "false") return false;
  if (value === "true") return true;
  throw new ApiError(400, "Invalid boolean", `${name} must be true or false.`);
}

function parsePositiveInteger(
  value: string | null,
  defaultValue: number,
  name: string,
  maximum = Number.MAX_SAFE_INTEGER,
): number {
  if (value === null) return defaultValue;
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ApiError(400, `Invalid ${name}`, `${name} must be a positive integer.`);
  }
  return parsed;
}

export async function HEAD(request: Request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function POST(request: Request) {
  try {
    const user = await requireRole(request, ["ROLE_ADMIN"]);
    const parsed = eventSchema.safeParse(await parseJson(request));
    if (!parsed.success) {
      throw new ApiError(422, "Validation failed", "The event or ticket details are invalid.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    if (new Date(parsed.data.endTime) <= new Date(parsed.data.startTime)) {
      throw new ApiError(
        422,
        "Invalid event time",
        "The event end time must be after its start time.",
      );
    }

    const image = await findUnsplashEventImage(parsed.data.title, parsed.data.location);
    const event = await transaction(async (client) => {
      const created = await client.query(
        `INSERT INTO events (
           title, location, start_time, end_time, status, image_id, image_url, image_alt,
           image_author, image_author_url, image_page_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, title, location, image_id AS "imageId", image_url AS "imageUrl",
                   image_alt AS "imageAlt", image_author AS "imageAuthor",
                   image_author_url AS "imageAuthorUrl", image_page_url AS "imagePageUrl",
                   start_time AS "startTime", end_time AS "endTime", status`,
        [
          parsed.data.title,
          parsed.data.location,
          parsed.data.startTime,
          parsed.data.endTime,
          parsed.data.status,
          image.imageId,
          image.imageUrl,
          image.imageAlt,
          image.imageAuthor,
          image.imageAuthorUrl,
          image.imagePageUrl,
        ],
      );
      const id = created.rows[0].id;
      const tickets = [];
      for (const ticket of parsed.data.ticketTypes) {
        const inserted = await client.query(
          `INSERT INTO ticket_types (event_id, name, price, total_quantity, available_quantity)
           VALUES ($1, $2, $3, $4, $4)
           RETURNING id, name, price, total_quantity AS "totalQuantity",
                     available_quantity AS "availableQuantity"`,
          [id, ticket.name, ticket.price, ticket.totalQuantity],
        );
        tickets.push(inserted.rows[0]);
      }
      await writeDecisionLog(client, request, {
        action: "event.created",
        entityType: "event",
        entityId: id,
        actorId: user.id,
        details: { status: parsed.data.status, ticketTypeCount: tickets.length },
      });
      return { ...created.rows[0], ticketTypes: tickets };
    });
    try {
      const eventId = Long.fromString(String(event.id));
      await ensureEventDetails(eventId);
      if (parsed.data.description) {
        await updateEventDetails(eventId, { $set: { description: parsed.data.description } });
      }
    } catch (error) {
      try {
        await (
          await getMongoDb()
        )
          .collection("event_details")
          .deleteOne({ eventId: Long.fromString(String(event.id)) });
      } catch (cleanupError) {
        console.error("Could not remove incomplete MongoDB event details:", cleanupError);
      }
      try {
        await transaction(async (client) => {
          await client.query("DELETE FROM events WHERE id = $1", [event.id]);
          await writeDecisionLog(client, request, {
            action: "event.creation_compensated",
            entityType: "event",
            entityId: event.id,
            actorId: user.id,
            details: { reason: "event_details_write_failed" },
          });
        });
      } catch (rollbackError) {
        console.error("Could not compensate a failed MongoDB event detail write:", rollbackError);
      }
      throw error;
    }
    await invalidatePublicEventCache(event.id);
    return apiResponse(
      request,
      hal(event, {
        self: { href: `/api/v1/events/${event.id}` },
        collection: { href: "/api/v1/events" },
      }),
      201,
      "postgres",
      {
        Location: `/api/v1/events/${event.id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
