import type { PoolClient } from "pg";

interface DecisionLogEntry {
  action: string;
  entityType: string;
  entityId: string | number;
  actorId?: number | null;
  details?: Record<string, unknown>;
}

export async function writeDecisionLog(
  client: PoolClient,
  request: Request | null,
  entry: DecisionLogEntry,
): Promise<void> {
  const requestId = request?.headers.get("x-request-id");
  await client.query(
    `INSERT INTO decision_log
       (request_id, actor_id, action, entity_type, entity_id, outcome, details)
     VALUES ($1, $2, $3, $4, $5, 'COMMITTED', $6)`,
    [
      requestId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId)
        ? requestId
        : null,
      entry.actorId ?? null,
      entry.action,
      entry.entityType,
      String(entry.entityId),
      entry.details ?? {},
    ],
  );
}
