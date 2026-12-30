import { randomUUID } from "node:crypto";
import type { Db } from "@tadaboard/db";
import { database } from "./database.server.ts";
import { redis } from "./redis.server.ts";
import { refreshScreens } from "./refresh.server.ts";

export type ScreenRow = { id: string; name: string; online: boolean };

const ONLINE = 70; // seconds. A connected TV says it again every 25 seconds.
const onlineKey = (id: string) => `screen:${id}:online`;

/** For one stream of one TV. Only for the page: a problem here must never stop the TV. */
export function trackOnline(id: string): { seen: () => void; gone: () => void } {
  const stream = randomUUID();
  const ignore = (error: Error) => console.error("Screen status not saved:", error.message);
  return {
    seen: () => void redis().set(onlineKey(id), stream, "EX", ONLINE).catch(ignore),
    // The TV may already have a newer stream: only the last one can say that it is gone.
    gone: () =>
      void redis()
        .eval(`if redis.call("GET", KEYS[1]) == ARGV[1] then redis.call("DEL", KEYS[1]) end`, 1, onlineKey(id), stream)
        .catch(ignore),
  };
}

export async function readScreens(accountId: string, db: Db = database()): Promise<ScreenRow[]> {
  const screens = await db.screen.findMany({
    where: { accountId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
  });
  if (screens.length === 0) return [];
  const online = await redis().mget(screens.map(({ id }) => onlineKey(id)));
  return screens.map((screen, i) => ({ ...screen, online: online[i] !== null }));
}

export const isId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

/** Returns false when the name is wrong. */
export async function renameScreen(accountId: string, id: unknown, name: unknown, db: Db = database()): Promise<boolean> {
  const text = typeof name === "string" ? name.trim() : "";
  if (text.length < 1 || text.length > 40) return false;
  if (isId(id)) await db.screen.updateMany({ where: { id, accountId }, data: { name: text } });
  return true;
}

/** The TV stops at once, forgets its token and shows a new code. */
export async function removeScreen(accountId: string, id: unknown, db: Db = database(), refresh = refreshScreens): Promise<void> {
  if (!isId(id)) return;
  await db.screen.deleteMany({ where: { id, accountId } });
  await refresh(accountId);
}
