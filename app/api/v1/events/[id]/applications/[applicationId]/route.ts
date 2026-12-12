import { Long } from "mongodb";
import { z } from "zod";
import { apiProblem, apiResponse, emptyResponse, parseJson } from "@/lib/api";
import { requireRole } from "@/lib/auth-utils";
import { getMongoDb, updateEventDetails } from "@/lib/db/mongodb";
import { transaction } from "@/lib/db/postgres";
import { ApiError } from "@/lib/utils/rfc9457Builder";

type RouteContext = { params: Promise<{ id: string; applicationId: string }> };

const technicalRiderSchema = z
  .object({
    soundSystem: z.string().max(500).optional(),
    lighting: z.string().max(500).optional(),
    stageDimensions: z.string().max(500).optional(),
    specialRequests: z.string().max(2000).optional(),
  })
  .strict();

const applicationPatchSchema = z
  .object({
    stageName: z.string().trim().min(2).max(100).optional(),
    genre: z.string().trim().min(2).max(50).optional(),
    requestedFee: z.number().finite().min(0).optional(),
    technicalRider: technicalRiderSchema.optional(),
  })
  .strict();

function validateIds(eventId: string, applicationId: string) {
  if (!/^\d+$/.test(eventId))
    throw new ApiError(400, "Invalid event ID", "The event ID must be numeric.");
  if (!/^\d+$/.test(applicationId))
    throw new ApiError(400, "Invalid application ID", "The application ID must be numeric.");
}

export async function PATCH(request: Request, context: RouteContext) {
  let riderUpdated = false;
  let updatedRiderVersion: number | undefined;
  let previousRider: Record<string, unknown> | undefined;
  let eventId = "";
  let performerId = "";

  try {
    const user = await requireRole(request, ["ROLE_PERFORMER"]);
    const params = await context.params;
    eventId = params.id;
    const applicationId = params.applicationId;
    validateIds(eventId, applicationId);
    if (
      !request.headers.get("content-type")?.toLowerCase().startsWith("application/merge-patch+json")
    ) {
      throw new ApiError(
        415,
        "Unsupported Media Type",
        "Use Content-Type: application/merge-patch+json.",
      );
    }

    const parsed = applicationPatchSchema.safeParse(await parseJson(request));
    if (!parsed.success || !Object.keys(parsed.data || {}).length) {
      throw new ApiError(422, "Validation failed", "Provide valid application fields to update.", {
        errors: parsed.success ? undefined : parsed.error.flatten().fieldErrors,
      });
    }

    const updated = await transaction(async (client) => {
      const current = await client.query(
        `SELECT id, event_id AS "eventId", performer_id AS "performerId",
                stage_name AS "stageName", genre, requested_fee AS "requestedFee", status
         FROM event_applications
         WHERE id = $1 AND event_id = $2
         FOR UPDATE`,
        [applicationId, eventId],
      );
      if (!current.rowCount || String(current.rows[0].performerId) !== String(user.id)) {
        throw new ApiError(404, "Application not found", "No application exists with this ID.");
      }
      if (current.rows[0].status !== "PENDING") {
        throw new ApiError(
          409,
          "Application already reviewed",
          "Only pending applications can be edited.",
        );
      }

      const result = await client.query(
        `UPDATE event_applications
         SET stage_name = $3, genre = $4, requested_fee = $5
         WHERE id = $1 AND event_id = $2 AND status = 'PENDING'
         RETURNING id, event_id AS "eventId", stage_name AS "stageName",
                   genre, requested_fee AS "requestedFee", status,
                   applied_at AS "appliedAt"`,
        [
          applicationId,
          eventId,
          parsed.data.stageName ?? current.rows[0].stageName,
          parsed.data.genre ?? current.rows[0].genre,
          parsed.data.requestedFee ?? current.rows[0].requestedFee,
        ],
      );
      if (!result.rowCount) {
        throw new ApiError(
          409,
          "Application already reviewed",
          "Only pending applications can be edited.",
        );
      }

      if (parsed.data.technicalRider) {
        performerId = String(user.id);
        const collection = (await getMongoDb()).collection("event_details");
        const eventDetails = await collection.findOne(
          { eventId: Long.fromString(eventId) },
          { projection: { riders: 1, version: 1 } },
        );
        previousRider = eventDetails?.riders?.[performerId];
        updatedRiderVersion = await updateEventDetails(
          Long.fromString(eventId),
          { $set: { [`riders.${performerId}`]: parsed.data.technicalRider } },
          eventDetails?.version,
        );
        riderUpdated = true;
      }
      return result.rows[0];
    });

    return apiResponse(
      request,
      {
        ...updated,
        _links: {
          self: { href: `/api/v1/events/${eventId}/applications/${applicationId}` },
          collection: { href: "/api/v1/performers/me/applications" },
        },
      },
      200,
      "postgres+mongo",
      {
        Location: `/api/v1/events/${eventId}/applications/${applicationId}`,
        "Content-Type": "application/hal+json; charset=utf-8",
      },
    );
  } catch (error) {
    if (riderUpdated) {
      try {
        const eventDetailsId = Long.fromString(eventId);
        if (previousRider === undefined) {
          await updateEventDetails(
            eventDetailsId,
            { $unset: { [`riders.${performerId}`]: "" } },
            updatedRiderVersion,
          );
        } else {
          await updateEventDetails(
            eventDetailsId,
            { $set: { [`riders.${performerId}`]: previousRider } },
            updatedRiderVersion,
          );
        }
      } catch (rollbackError) {
        console.error("Could not compensate a failed MongoDB rider update:", rollbackError);
      }
    }
    return apiProblem(request, error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  let riderRemoved = false;
  let updatedRiderVersion: number | undefined;
  let previousRider: Record<string, unknown> | undefined;
  let eventId = "";
  let performerId = "";

  try {
    const user = await requireRole(request, ["ROLE_PERFORMER"]);
    const params = await context.params;
    eventId = params.id;
    const applicationId = params.applicationId;
    validateIds(eventId, applicationId);
    performerId = String(user.id);

    await transaction(async (client) => {
      const current = await client.query(
        `SELECT performer_id AS "performerId", status
         FROM event_applications
         WHERE id = $1 AND event_id = $2
         FOR UPDATE`,
        [applicationId, eventId],
      );
      if (!current.rowCount || String(current.rows[0].performerId) !== performerId) {
        throw new ApiError(404, "Application not found", "No application exists with this ID.");
      }
      if (current.rows[0].status !== "PENDING") {
        throw new ApiError(
          409,
          "Application already reviewed",
          "Only pending applications can be deleted.",
        );
      }

      const collection = (await getMongoDb()).collection("event_details");
      const eventDetails = await collection.findOne(
        { eventId: Long.fromString(eventId) },
        { projection: { riders: 1, version: 1 } },
      );
      previousRider = eventDetails?.riders?.[performerId];
      if (previousRider !== undefined) {
        updatedRiderVersion = await updateEventDetails(
          Long.fromString(eventId),
          { $unset: { [`riders.${performerId}`]: "" } },
          eventDetails?.version,
        );
        riderRemoved = true;
      }

      await client.query(
        "DELETE FROM event_applications WHERE id = $1 AND event_id = $2 AND status = 'PENDING'",
        [applicationId, eventId],
      );
    });
    return emptyResponse(
      request,
      204,
      { Location: `/api/v1/events/${eventId}/applications/${applicationId}` },
      "postgres+mongo",
    );
  } catch (error) {
    if (riderRemoved && previousRider !== undefined) {
      try {
        await updateEventDetails(
          Long.fromString(eventId),
          { $set: { [`riders.${performerId}`]: previousRider } },
          updatedRiderVersion,
        );
      } catch (rollbackError) {
        console.error("Could not compensate a failed MongoDB rider removal:", rollbackError);
      }
    }
    return apiProblem(request, error);
  }
}
