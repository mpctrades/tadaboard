import { redis } from "./redis.server.ts";

const WINDOW = 10 * 60; // seconds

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
