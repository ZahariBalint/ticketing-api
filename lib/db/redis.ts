import Redis from "ioredis";

const globalForRedis = globalThis as typeof globalThis & { redisClient?: Redis };

export function getRedis(): Redis {
  if (!process.env.REDIS_URL) {
    throw new Error("REDIS_URL is required to connect to Redis.");
  }
  globalForRedis.redisClient ??= new Redis(process.env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  return globalForRedis.redisClient;
}

export async function releaseLock(key: string, token: string): Promise<void> {
  await getRedis().eval(
    "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
    1,
    key,
    token,
  );
}
