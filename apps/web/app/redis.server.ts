import { Redis } from "ioredis";

let shared: Redis | undefined;

/** The Redis connection of the website for short commands. The live stream has its own. */
export function redis(): Redis {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Missing setting: REDIS_URL. See .env.example");
  if (shared) return shared;
  shared = new Redis(url, { maxRetriesPerRequest: 1, commandTimeout: 3000 });
  shared.on("error", (error) => console.error("Redis:", error.message || error.name));
  return shared;
}
