import { Redis } from "ioredis";

const WINDOW = 10 * 60; // seconds

let shared: Redis | undefined;
function redis(): Redis {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Missing setting: REDIS_URL. See .env.example");
  if (shared) return shared;
  shared = new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 3000 });
  shared.on("error", (error) => console.error("Redis:", error.message || error.name));
  return shared;
}

/**
 * Counts a try before we look at it, so that many at the same moment cannot pass.
 * Returns null when there were too many. Call "forgive" when the try was right.
 */
export async function countTry(name: string, limit: number): Promise<{ forgive: () => Promise<unknown> } | null> {
  const key = `tries:${name}`;
  const results = await redis().multi().incr(key).expire(key, WINDOW, "NX").exec();
  const [error, count] = results?.[0] ?? [new Error("Redis did not count the try")];
  if (error) throw error;
  return Number(count) > limit ? null : { forgive: () => redis().decr(key) };
}
