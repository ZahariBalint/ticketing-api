import { apiProblem, apiResponse } from "@/lib/api";
import { getRequestUser } from "@/lib/auth-utils";
import { query } from "@/lib/db/postgres";
import { ApiError } from "@/lib/utils/rfc9457Builder";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    const { id } = await context.params;
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid reservation ID", "The reservation ID must be numeric.");
    const result = await query(
      `SELECT r.id AS "reservationId", r.quantity, r.total_price AS "totalPrice",
              r.status, e.title AS "eventTitle", e.location, e.start_time AS "startTime",
              t.name AS "ticketName", u.full_name AS "holderName"
       FROM reservations r
       JOIN ticket_types t ON t.id = r.ticket_type_id
       JOIN events e ON e.id = t.event_id
       JOIN users u ON u.id = r.user_id
       WHERE r.id = $1 AND r.user_id = $2`,
      [id, user.id],
    );
    if (!result.rowCount || result.rows[0].status !== "CONFIRMED") {
      throw new ApiError(
        404,
        "Ticket not found",
        "A ticket is available only for a paid reservation.",
      );
    }
    const ticket = {
      ...result.rows[0],
      _links: {
        self: { href: `/api/v1/reservations/${id}/ticket` },
        reservation: { href: `/api/v1/reservations/${id}` },
      },
    };
    return apiResponse(request, ticket, 200, "postgres", {
      "Content-Disposition": `attachment; filename="ticket-${id}.json"`,
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json; charset=utf-8",
    });
  } catch (error) {
    return apiProblem(request, error);
  }
}
