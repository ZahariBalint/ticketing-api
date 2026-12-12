import { createHash } from "node:crypto";
import { apiProblem } from "@/lib/api";
import { getRedis } from "@/lib/db/redis";
import { ApiError } from "@/lib/utils/rfc9457Builder";

const fixedWindowScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

export async function rateLimit(
  request: Request,
  operation: string,
  subject: string,
  maximum: number,
  windowSeconds: number,
): Promise<Response | null> {
  const subjectHash = createHash("sha256").update(subject).digest("hex");
  const key = `rate-limit:${operation}:${subjectHash}`;

  try {
    const result: unknown = await getRedis().eval(fixedWindowScript, 1, key, windowSeconds);
    if (!Array.isArray(result) || result.length !== 2) {
      throw new Error("Redis returned an invalid rate-limit result.");
    }

    const count = Number(result[0]);
    const retryAfter = Number(result[1]);
    if (!Number.isSafeInteger(count) || !Number.isSafeInteger(retryAfter) || retryAfter < 0) {
      throw new Error("Redis returned invalid rate-limit counters.");
    }
    if (count <= maximum) return null;

    const waitSeconds = Math.max(1, retryAfter);
    const response = apiProblem(
      request,
      new ApiError(429, "Too Many Requests", "Too many requests. Try again later.", {
        limit: maximum,
        retryAfter: waitSeconds,
      }),
    );
    response.headers.set("Retry-After", String(waitSeconds));
    response.headers.set("X-RateLimit-Limit", String(maximum));
    response.headers.set("X-RateLimit-Remaining", "0");
    return response;
  } catch (error) {
    console.error("Could not check the API rate limit:", error);
    return apiProblem(
      request,
      new ApiError(
        503,
        "Rate limiting unavailable",
        "The request could not be safely rate-limited.",
      ),
    );
  }
}

export function rateLimitClientAddress(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
