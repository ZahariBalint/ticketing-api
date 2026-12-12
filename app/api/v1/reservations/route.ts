import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { requireRole } from "@/lib/auth-utils";
import { getRedis, releaseLock } from "@/lib/db/redis";
import { acquireTicketLock, query, transaction } from "@/lib/db/postgres";
import { invalidatePublicEventCache } from "@/lib/cache/public-events";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";
import { rateLimit } from "@/lib/rate-limit";
import { writeDecisionLog } from "@/lib/db/decision-log";

const reservationSchema = z.object({
  ticketTypeId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(10),
});

export async function POST(request: Request) {
  const token = randomUUID();
  let userLock: string | null = null;
  let inventoryLock: string | null = null;
  let keepUserLock = false;
  try {
    const redis = getRedis();
    const user = await requireRole(request, ["ROLE_USER"]);
    const limited = await rateLimit(request, "reservation-user", String(user.id), 20, 60);
    if (limited) return limited;

    const parsed = reservationSchema.safeParse(await parseJson(request));
    if (!parsed.success)
      throw new ApiError(
        422,
        "Validation failed",
        "A valid ticket type and quantity (1–10) are required.",
        { errors: parsed.error.flatten().fieldErrors },
      );
    const fence = await query<{ token: string }>(
      "SELECT nextval('reservation_fencing_seq')::text AS token",
    );
    const fencingToken = fence.rows[0].token;
    userLock = `lock:reservation:${user.id}:${parsed.data.ticketTypeId}`;
    inventoryLock = `lock:inventory:${parsed.data.ticketTypeId}`;

    if (!(await redis.set(userLock, token, "EX", 600, "NX"))) {
      throw new ApiError(
        409,
        "Reservation in progress",
        "You already have an active reservation for this ticket type.",
      );
    }
    if (!(await redis.set(inventoryLock, token, "EX", 30, "NX"))) {
      throw new ApiError(
        409,
        "Inventory busy",
        "Another reservation is currently updating this ticket inventory.",
      );
    }

    const result = await transaction(async (client) => {
      await acquireTicketLock(client, parsed.data.ticketTypeId);
      const ticket = await client.query(
        `SELECT t.id, t.price, t.available_quantity AS "availableQuantity",
                e.id AS "eventId", e.status AS "eventStatus"
         FROM ticket_types t JOIN events e ON e.id = t.event_id
         WHERE t.id = $1 FOR UPDATE`,
        [parsed.data.ticketTypeId],
      );
      if (!ticket.rowCount || ticket.rows[0].eventStatus !== "PUBLISHED") {
        throw new ApiError(
          404,
          "Ticket type not found",
          "The requested ticket type is unavailable.",
        );
      }
      const fenced = await client.query(
        `UPDATE ticket_types
         SET fencing_token = $2
         WHERE id = $1 AND fencing_token < $2
         RETURNING fencing_token`,
        [parsed.data.ticketTypeId, fencingToken],
      );
      if (!fenced.rowCount) {
        throw new ApiError(
          409,
          "Stale reservation lock",
          "This reservation attempt was superseded by a newer lock.",
        );
      }
      const stock = await client.query(
        `UPDATE ticket_types SET available_quantity = available_quantity - $2
         WHERE id = $1 AND available_quantity >= $2
         RETURNING available_quantity`,
        [parsed.data.ticketTypeId, parsed.data.quantity],
      );
      if (!stock.rowCount)
        throw new ApiError(
          422,
          "Insufficient inventory",
          "There are not enough tickets available.",
        );

      const created = await client.query(
        `INSERT INTO reservations (user_id, ticket_type_id, quantity, total_price, status, expires_at, lock_token)
         SELECT $1, t.id, $3::integer, t.price * $3::integer,
                'PENDING', NOW() + INTERVAL '10 minutes', $4
         FROM ticket_types t WHERE t.id = $2
         RETURNING id, ticket_type_id AS "ticketTypeId", quantity, total_price AS "totalPrice",
                   status, expires_at AS "expiresAt", created_at AS "createdAt"`,
        [user.id, parsed.data.ticketTypeId, parsed.data.quantity, token],
      );
      await writeDecisionLog(client, request, {
        action: "reservation.created",
        entityType: "reservation",
        entityId: created.rows[0].id,
        actorId: user.id,
        details: {
          ticketTypeId: parsed.data.ticketTypeId,
          quantity: parsed.data.quantity,
          totalPrice: created.rows[0].totalPrice,
        },
      });
      await redis.set(
        `ticket:count:${parsed.data.ticketTypeId}`,
        String(stock.rows[0].available_quantity),
      );
      return { reservation: created.rows[0], eventId: ticket.rows[0].eventId };
    });

    await invalidatePublicEventCache(result.eventId);
    keepUserLock = true;
    return apiResponse(
      request,
      hal(
        { ...result.reservation, secondsRemaining: 600 },
        {
          self: { href: `/api/v1/reservations/${result.reservation.id}` },
          payment: {
            href: `/api/v1/reservations/${result.reservation.id}/payment`,
            method: "POST",
          },
          cancel: { href: `/api/v1/reservations/${result.reservation.id}`, method: "DELETE" },
        },
      ),
      201,
      "postgres+redis",
      {
        Location: `/api/v1/reservations/${result.reservation.id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  } finally {
    if (inventoryLock) {
      try {
        await releaseLock(inventoryLock, token);
      } catch (error) {
        console.error("Could not release ticket inventory lock:", error);
      }
    }
    if (userLock && !keepUserLock) {
      try {
        await releaseLock(userLock, token);
      } catch (error) {
        console.error("Could not release reservation lock:", error);
      }
    }
  }
}
