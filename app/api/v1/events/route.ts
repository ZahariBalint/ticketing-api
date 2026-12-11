import { Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, etagResponse, parseJson } from "@/lib/api";
import { getMongoDb } from "@/lib/db/mongodb";
import { query, transaction } from "@/lib/db/postgres";
import { getOptionalRequestUser, requireRole } from "@/lib/auth-utils";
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
    let cacheStatus: "HIT" | "MISS" | "BYPASS" = "BYPASS";
    if (!user) {
      const cached = await readPublicEventCache<unknown>(PUBLIC_EVENT_LIST_CACHE_KEY);
      cacheStatus = cached.status;
      if (cached.value !== null) {
        const response = etagResponse(request, cached.value, "redis-cache");
        response.headers.set("X-Cache", cached.status);
        return response;
      }
    }

    const result = await query(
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
       WHERE ($1::boolean OR e.status = 'PUBLISHED')
       GROUP BY e.id
       ORDER BY e.start_time ASC`,
      [showAll],
    );
    const events = result.rows.map((event) =>
      hal(event, {
        self: { href: `/api/v1/events/${event.id}` },
        item: { href: `/api/v1/events/${event.id}` },
      }),
    );
    const body = hal(
      { count: events.length, events },
      {
        self: { href: "/api/v1/events" },
        collection: { href: "/api/v1/events" },
      },
    );
    if (!user) await writePublicEventCache(PUBLIC_EVENT_LIST_CACHE_KEY, body);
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

export async function HEAD(request: Request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function POST(request: Request) {
  try {
    await requireRole(request, ["ROLE_ADMIN"]);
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

    const image = await findUnsplashEventImage(`${parsed.data.title} ${parsed.data.location}`);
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
      return { ...created.rows[0], ticketTypes: tickets };
    });
    try {
      await (await getMongoDb()).collection("event_details").updateOne(
        { eventId: Long.fromString(String(event.id)) },
        {
          $set: parsed.data.description ? { description: parsed.data.description } : {},
          $setOnInsert: {
            eventId: Long.fromString(String(event.id)),
            performers: [],
            technicalRider: {},
          },
        },
        { upsert: true },
      );
    } catch (error) {
      try {
        await query("DELETE FROM events WHERE id = $1", [event.id]);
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
