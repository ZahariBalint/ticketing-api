import { drainCacheInvalidationOutbox } from "@/lib/cache/outbox";

const globalForCacheWorker = globalThis as typeof globalThis & {
  cacheInvalidationWorker?: NodeJS.Timeout;
};

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || globalForCacheWorker.cacheInvalidationWorker) return;

  const drain = async () => {
    try {
      await drainCacheInvalidationOutbox();
    } catch (error) {
      console.error("Could not drain the cache invalidation outbox:", error);
    }
  };

  void drain();
  globalForCacheWorker.cacheInvalidationWorker = setInterval(() => void drain(), 10_000);
  globalForCacheWorker.cacheInvalidationWorker.unref();
}
