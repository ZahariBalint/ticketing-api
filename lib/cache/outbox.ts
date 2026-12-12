import { invalidatePublicEventCacheNow } from "@/lib/cache/public-events";
import { transaction } from "@/lib/db/postgres";

export async function drainCacheInvalidationOutbox(): Promise<void> {
  await transaction(async (client) => {
    const pending = await client.query<{ id: string; eventId: string }>(
      `SELECT id, event_id AS "eventId"
       FROM cache_invalidation_outbox
       WHERE processed_at IS NULL
       ORDER BY id
       LIMIT 100
       FOR UPDATE SKIP LOCKED`,
    );

    for (const item of pending.rows) {
      if (!(await invalidatePublicEventCacheNow(item.eventId))) continue;
      await client.query(
        "UPDATE cache_invalidation_outbox SET processed_at = CURRENT_TIMESTAMP WHERE id = $1",
        [item.id],
      );
    }

    await client.query(
      `DELETE FROM cache_invalidation_outbox
       WHERE processed_at < CURRENT_TIMESTAMP - INTERVAL '7 days'`,
    );
  });
}
