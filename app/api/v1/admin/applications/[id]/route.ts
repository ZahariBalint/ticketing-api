import { z } from "zod";
import { apiProblem, apiResponse, parseJson } from "@/lib/api";
import { requireRole } from "@/lib/auth-utils";
import { query } from "@/lib/db/postgres";
import { ApiError } from "@/lib/utils/rfc9457Builder";
import { hal } from "@/lib/utils/halBuilder";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireRole(request, ["ROLE_ADMIN"]);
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
    if (!/^\d+$/.test(id))
      throw new ApiError(400, "Invalid application ID", "The application ID must be numeric.");
    const parsed = z
      .object({ status: z.enum(["APPROVED", "REJECTED"]) })
      .strict()
      .safeParse(await parseJson(request));
    if (!parsed.success)
      throw new ApiError(422, "Validation failed", "Set status to APPROVED or REJECTED.", {
        errors: parsed.error.flatten().fieldErrors,
      });
    const result = await query(
      `UPDATE event_applications SET status = $2 WHERE id = $1 AND status = 'PENDING'
       RETURNING id, event_id AS "eventId", status`,
      [id, parsed.data.status],
    );
    if (!result.rowCount) {
      const existing = await query("SELECT status FROM event_applications WHERE id = $1", [id]);
      if (!existing.rowCount)
        throw new ApiError(404, "Application not found", "No application exists with this ID.");
      throw new ApiError(
        409,
        "Application already reviewed",
        "Only pending applications can be reviewed.",
      );
    }
    const application = result.rows[0];
    return apiResponse(
      request,
      hal(application, {
        self: { href: `/api/v1/admin/applications/${id}` },
        event: { href: `/api/v1/events/${application.eventId}` },
      }),
      200,
      "postgres",
      {
        Location: `/api/v1/admin/applications/${id}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
