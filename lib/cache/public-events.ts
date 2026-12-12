import { getRedis } from "@/lib/db/redis";
import { query } from "@/lib/db/postgres";

const PUBLIC_EVENT_CACHE_TTL_SECONDS = 30;
export const PUBLIC_EVENT_LIST_CACHE_KEY = "cache:public-events:list:v2";
const PUBLIC_EVENT_ITEM_PREFIX = "cache:public-events:item:";
const METRIC_PREFIX = "metrics:public-events-cache:";

const metricKeys = {
  hits: `${METRIC_PREFIX}hits`,
  misses: `${METRIC_PREFIX}misses`,
  writes: `${METRIC_PREFIX}writes`,
  invalidations: `${METRIC_PREFIX}invalidations`,
  errors: `${METRIC_PREFIX}errors`,
} as const;

export type PublicEventCacheStatus = "HIT" | "MISS" | "BYPASS";

export function publicEventItemCacheKey(eventId: string | number): string {
  return `${PUBLIC_EVENT_ITEM_PREFIX}${eventId}`;
}

export async function readPublicEventCache<T>(
  key: string,
): Promise<{ value: T | null; status: PublicEventCacheStatus }> {
  let serialized: string | null;
  try {
    const result: unknown = await getRedis().eval(
      `local value = redis.call('GET', KEYS[1])
       if value then
         redis.call('INCR', KEYS[2])
       else
         redis.call('INCR', KEYS[3])
       end
       return value`,
      3,
      key,
      metricKeys.hits,
      metricKeys.misses,
    );
    if (result !== null && typeof result !== "string") {
      throw new Error("Redis returned an invalid public event cache value.");
    }
    serialized = result;
  } catch (error) {
    console.error("Could not read the public event cache; falling back to PostgreSQL:", error);
    recordMetric("errors");
    return { value: null, status: "BYPASS" };
  }

  if (serialized === null) return { value: null, status: "MISS" };

  try {
    return { value: JSON.parse(serialized) as T, status: "HIT" };
  } catch (error) {
    console.error("Invalid public event cache entry; falling back to PostgreSQL:", error);
    recordMetric("errors");
    try {
      await getRedis().del(key);
    } catch (deleteError) {
      console.error("Could not delete the invalid public event cache entry:", deleteError);
    }
    return { value: null, status: "BYPASS" };
  }
}

export async function writePublicEventCache(key: string, value: unknown): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined)
      throw new Error("Public event cache values must be serializable.");
    await getRedis().eval(
      `redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
       redis.call('INCR', KEYS[2])
       return 1`,
      2,
      key,
      metricKeys.writes,
      serialized,
      String(PUBLIC_EVENT_CACHE_TTL_SECONDS),
    );
  } catch (error) {
    console.error("Could not write the public event cache:", error);
    recordMetric("errors");
  }
}

export async function invalidatePublicEventCache(eventId: string | number): Promise<void> {
  if (await invalidatePublicEventCacheNow(eventId)) return;
  try {
    await query("INSERT INTO cache_invalidation_outbox (event_id) VALUES ($1)", [eventId]);
  } catch (error) {
    console.error("Could not queue a public event cache invalidation:", error);
  }
}

export async function invalidatePublicEventCacheNow(
  eventId: string | number,
): Promise<boolean> {
  try {
    await getRedis().eval(
      `local deleted = redis.call('DEL', KEYS[1], KEYS[2])
       redis.call('INCR', KEYS[3])
       return deleted`,
      3,
      PUBLIC_EVENT_LIST_CACHE_KEY,
      publicEventItemCacheKey(eventId),
      metricKeys.invalidations,
    );
    return true;
  } catch (error) {
    console.error("Could not invalidate the public event cache:", error);
    recordMetric("errors");
    return false;
  }
}

export async function getPublicEventCacheMetrics(): Promise<{
  hits: number;
  misses: number;
  writes: number;
  invalidations: number;
  errors: number;
}> {
  const values = await getRedis().mget(
    metricKeys.hits,
    metricKeys.misses,
    metricKeys.writes,
    metricKeys.invalidations,
    metricKeys.errors,
  );
  const [hits, misses, writes, invalidations, errors] = values.map((value) =>
    Number.parseInt(value || "0", 10),
  );
  return { hits, misses, writes, invalidations, errors };
}

function recordMetric(metric: keyof typeof metricKeys): void {
  try {
    void getRedis()
      .incr(metricKeys[metric])
      .catch((error: unknown) => {
        console.error(`Could not record public event cache ${metric} metric:`, error);
      });
  } catch (error) {
    console.error(`Could not record public event cache ${metric} metric:`, error);
  }
}
