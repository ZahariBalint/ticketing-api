import { apiProblem, apiResponse } from "@/lib/api";
import { getMongoDb } from "@/lib/db/mongodb";
import { getRedis } from "@/lib/db/redis";
import { getPool } from "@/lib/db/postgres";
import { requireRole } from "@/lib/auth-utils";
import { getPublicEventCacheMetrics } from "@/lib/cache/public-events";

export async function GET(request: Request) {
  try {
    await requireRole(request, ["ROLE_ADMIN"]);
    const [postgres, mongo, redis, publicEventCache] = await Promise.all([
      getPool().query(
        "SELECT current_database() AS database, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM events) AS events, (SELECT count(*) FROM reservations) AS reservations",
      ),
      getMongoDb(),
      getRedis().info("stats"),
      getPublicEventCacheMetrics(),
    ]);
    const info = Object.fromEntries(
      redis
        .split("\r\n")
        .filter((line) => line && !line.startsWith("#"))
        .map((line) => {
          const [key, value] = line.split(":");
          return [key, value] as const;
        }),
    );
    const [eventDetails, reviews] = await Promise.all([
      mongo.collection("event_details").countDocuments(),
      mongo.collection("reviews").countDocuments(),
    ]);
    return apiResponse(
      request,
      {
        postgres: postgres.rows[0],
        mongodb: { eventDetails, reviews },
        redis: {
          totalConnectionsReceived: Number(info.total_connections_received || 0),
          totalCommandsProcessed: Number(info.total_commands_processed || 0),
          keyspaceHits: Number(info.keyspace_hits || 0),
          keyspaceMisses: Number(info.keyspace_misses || 0),
          publicEventCache,
        },
        _links: { self: { href: "/api/v1/admin/storage-stats" } },
      },
      200,
      "postgres+mongo+redis",
      { "Cache-Control": "private, no-store" },
    );
  } catch (error) {
    return apiProblem(request, error);
  }
}
