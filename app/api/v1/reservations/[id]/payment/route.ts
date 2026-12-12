import { randomUUID } from "node:crypto";
import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { getRequestUser } from "@/lib/auth-utils";
import { getRedis } from "@/lib/db/redis";
import { acquireTicketLock, transaction } from "@/lib/db/postgres";
import { invalidatePublicEventCache } from "@/lib/cache/public-events";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";
import { writeDecisionLog } from "@/lib/db/decision-log";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (user.role !== "ROLE_USER")
      throw new ApiError(403, "Forbidden", "Only customers can pay for reservations.");
    const { id } = await context.params;
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid reservation ID", "The reservation ID must be numeric.");
    const parsed = z
      .object({ paymentMethod: z.enum(["DEMO_CARD", "DEMO_WALLET"]).default("DEMO_CARD") })
      .safeParse(await parseJson(request));
    if (!parsed.success)
      throw new ApiError(422, "Validation failed", "Select DEMO_CARD or DEMO_WALLET.", {
        errors: parsed.error.flatten().fieldErrors,
      });

    const outcome = await transaction(async (client) => {
      const reference = await client.query(
        `SELECT r.ticket_type_id AS "ticketTypeId", t.event_id AS "eventId"
         FROM reservations r JOIN ticket_types t ON t.id = r.ticket_type_id
         WHERE r.id = $1`,
        [id],
      );
      if (!reference.rowCount)
        throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
      await acquireTicketLock(client, reference.rows[0].ticketTypeId);
      const found = await client.query(
        `SELECT id, user_id AS "userId", ticket_type_id AS "ticketTypeId", quantity,
                total_price AS "totalPrice", status, expires_at AS "expiresAt",
                lock_token AS "lockToken"
         FROM reservations WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!found.rowCount || Number(found.rows[0].userId) !== user.id) {
        throw new ApiError(404, "Reservation not found", "No reservation exists with this ID.");
      }
      const reservation = found.rows[0];
      if (reservation.status !== "PENDING")
        throw new ApiError(409, "Payment unavailable", "Only pending reservations can be paid.");
      if (new Date(reservation.expiresAt) <= new Date()) {
        await client.query("UPDATE reservations SET status = 'EXPIRED' WHERE id = $1", [id]);
        const stock = await client.query(
          `UPDATE ticket_types SET available_quantity = LEAST(total_quantity, available_quantity + $2)
           WHERE id = $1 RETURNING available_quantity`,
          [reservation.ticketTypeId, reservation.quantity],
        );
        await writeDecisionLog(client, request, {
          action: "reservation.expired",
          entityType: "reservation",
          entityId: id,
          actorId: user.id,
          details: { reason: "payment_after_expiry" },
        });
        return {
          expired: true,
          reservation,
          eventId: reference.rows[0].eventId,
          availableQuantity: stock.rows[0].available_quantity,
        };
      }
      const transactionReference = `DEMO-${randomUUID()}`;
      const payment = await client.query(
        `INSERT INTO payments (reservation_id, transaction_reference, payment_method, amount, status)
         VALUES ($1, $2, $3, $4, 'SUCCESS')
         RETURNING transaction_reference AS "transactionReference", payment_method AS "paymentMethod",
                   amount, status, processed_at AS "processedAt"`,
        [id, transactionReference, parsed.data.paymentMethod, reservation.totalPrice],
      );
      await client.query("UPDATE reservations SET status = 'CONFIRMED' WHERE id = $1", [id]);
      await writeDecisionLog(client, request, {
        action: "reservation.payment_confirmed",
        entityType: "reservation",
        entityId: id,
        actorId: user.id,
        details: { paymentMethod: parsed.data.paymentMethod },
      });
      return {
        expired: false,
        reservation,
        eventId: reference.rows[0].eventId,
        payment: payment.rows[0],
      };
    });

    const redis = getRedis();
    if (outcome.expired) {
      await redis.set(
        `ticket:count:${outcome.reservation.ticketTypeId}`,
        String(outcome.availableQuantity),
      );
      await invalidatePublicEventCache(outcome.eventId);
      const response = apiProblem(
        request,
        new ApiError(410, "Reservation expired", "The 10-minute reservation window has expired."),
      );
      response.headers.set("Location", `/api/v1/reservations/${id}`);
      return response;
    }
    const lockKey = `lock:reservation:${user.id}:${outcome.reservation.ticketTypeId}`;
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      lockKey,
      outcome.reservation.lockToken,
    );
    return apiResponse(
      request,
      hal(
        {
          reservationId: Number(id),
          status: "CONFIRMED",
          payment: outcome.payment,
        },
        {
          self: { href: `/api/v1/reservations/${id}/payment` },
          ticket: { href: `/api/v1/reservations/${id}/ticket` },
          reservation: { href: `/api/v1/reservations/${id}` },
        },
      ),
      201,
      "postgres+redis",
      {
        Location: `/api/v1/reservations/${id}/payment`,
        "Content-Type": "application/hal+json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
