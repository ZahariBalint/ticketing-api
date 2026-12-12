import { z } from "zod";
import { apiProblem, apiResponse } from "@/lib/api";
import { getRequestUser } from "@/lib/auth-utils";
import { getRedis } from "@/lib/db/redis";
import { acquireTicketLock, transaction } from "@/lib/db/postgres";
import { invalidatePublicEventCache } from "@/lib/cache/public-events";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";
import { writeDecisionLog } from "@/lib/db/decision-log";

type RouteContext = { params: Promise<{ id: string }> };
const idSchema = z.string().regex(/^\d+$/);

async function findReservation(request: Request, id: string) {
  const user = await getRequestUser(request);
  return transaction(async (client) => {
    const reference = await client.query(
      'SELECT ticket_type_id AS "ticketTypeId" FROM reservations WHERE id = $1',
      [id],
    );
    if (!reference.rowCount)
      throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
    await acquireTicketLock(client, reference.rows[0].ticketTypeId);
    const result = await client.query(
      `SELECT r.id, r.user_id AS "userId", r.ticket_type_id AS "ticketTypeId",
              r.quantity, r.total_price AS "totalPrice", r.status,
              r.expires_at AS "expiresAt", r.created_at AS "createdAt",
              r.lock_token AS "lockToken", t.name AS "ticketName", e.title AS "eventTitle",
              e.id AS "eventId"
       FROM reservations r
       JOIN ticket_types t ON t.id = r.ticket_type_id
       JOIN events e ON e.id = t.event_id
       WHERE r.id = $1 FOR UPDATE`,
      [id],
    );
    if (
      !result.rowCount ||
      (Number(result.rows[0].userId) !== user.id && user.role !== "ROLE_ADMIN")
    ) {
      throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
    }

    const reservation = result.rows[0];
    let expiredOnRead = false;
    if (reservation.status === "PENDING" && new Date(reservation.expiresAt) <= new Date()) {
      const expired = await client.query(
        `UPDATE reservations SET status = 'EXPIRED'
         WHERE id = $1 AND status = 'PENDING'
         RETURNING ticket_type_id AS "ticketTypeId", quantity`,
        [id],
      );
      if (expired.rowCount) {
        const stock = await client.query(
          `UPDATE ticket_types SET available_quantity = LEAST(total_quantity, available_quantity + $2)
           WHERE id = $1 RETURNING available_quantity`,
          [expired.rows[0].ticketTypeId, expired.rows[0].quantity],
        );
        await writeDecisionLog(client, request, {
          action: "reservation.expired",
          entityType: "reservation",
          entityId: id,
          actorId: user.id,
          details: { reason: "reservation_read_after_expiry" },
        });
        reservation.status = "EXPIRED";
        reservation.availableQuantity = stock.rows[0].available_quantity;
        expiredOnRead = true;
      }
    }
    reservation.expiredOnRead = expiredOnRead;
    return reservation;
  });
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid reservation ID", "The reservation ID must be numeric.");
    const reservation = await findReservation(request, id);
    if (reservation.availableQuantity !== undefined) {
      await getRedis().set(
        `ticket:count:${reservation.ticketTypeId}`,
        String(reservation.availableQuantity),
      );
      await invalidatePublicEventCache(reservation.eventId);
    }
    const { expiredOnRead, ...reservationBody } = reservation;
    const secondsRemaining =
      reservation.status === "PENDING"
        ? Math.max(0, Math.ceil((new Date(reservation.expiresAt).getTime() - Date.now()) / 1000))
        : 0;
    return apiResponse(
      request,
      hal(
        { ...reservationBody, lockToken: undefined, secondsRemaining },
        {
          self: { href: `/api/v1/reservations/${id}` },
          ...(reservation.status === "PENDING"
            ? {
                payment: { href: `/api/v1/reservations/${id}/payment`, method: "POST" },
                cancel: { href: `/api/v1/reservations/${id}`, method: "DELETE" },
              }
            : {}),
          ...(reservation.status === "CONFIRMED"
            ? { ticket: { href: `/api/v1/reservations/${id}/ticket` } }
            : {}),
        },
      ),
      200,
      "postgres+redis",
      {
        ...(expiredOnRead ? { Location: `/api/v1/reservations/${id}` } : {}),
        "Content-Type": "application/hal+json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success)
      throw new ApiError(400, "Invalid reservation ID", "The reservation ID must be numeric.");
    const user = await getRequestUser(request);
    const result = await transaction(async (client) => {
      const reference = await client.query(
        `SELECT r.ticket_type_id AS "ticketTypeId", t.event_id AS "eventId"
         FROM reservations r JOIN ticket_types t ON t.id = r.ticket_type_id
         WHERE r.id = $1`,
        [id],
      );
      if (!reference.rowCount)
        throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
      await acquireTicketLock(client, reference.rows[0].ticketTypeId);
      const reservation = await client.query(
        `SELECT id, user_id AS "userId", ticket_type_id AS "ticketTypeId",
                quantity, status, lock_token AS "lockToken", expires_at AS "expiresAt"
         FROM reservations WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (
        !reservation.rowCount ||
        (Number(reservation.rows[0].userId) !== user.id && user.role !== "ROLE_ADMIN")
      ) {
        throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
      }
      const current = reservation.rows[0];
      if (current.status !== "PENDING")
        throw new ApiError(
          409,
          "Reservation cannot be cancelled",
          "Only pending reservations can be cancelled.",
        );
      const cancelled = await client.query(
        "UPDATE reservations SET status = 'CANCELLED' WHERE id = $1 RETURNING id, ticket_type_id AS \"ticketTypeId\"",
        [id],
      );
      const stock = await client.query(
        `UPDATE ticket_types SET available_quantity = LEAST(total_quantity, available_quantity + $2)
         WHERE id = $1 RETURNING available_quantity`,
        [current.ticketTypeId, current.quantity],
      );
      await writeDecisionLog(client, request, {
        action: "reservation.cancelled",
        entityType: "reservation",
        entityId: id,
        actorId: user.id,
      });
      return {
        reservation: current,
        eventId: reference.rows[0].eventId,
        availableQuantity: stock.rows[0].available_quantity,
        cancelled: cancelled.rows[0],
      };
    });
    await invalidatePublicEventCache(result.eventId);
    await getRedis().set(
      `ticket:count:${result.reservation.ticketTypeId}`,
      String(result.availableQuantity),
    );
    const redis = getRedis();
    const lockKey = `lock:reservation:${result.reservation.userId}:${result.reservation.ticketTypeId}`;
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      lockKey,
      result.reservation.lockToken,
    );
    return apiResponse(
      request,
      hal({ id, status: "CANCELLED" }, { self: { href: `/api/v1/reservations/${id}` } }),
      200,
      "postgres+redis",
      {
        Location: `/api/v1/reservations/${id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
