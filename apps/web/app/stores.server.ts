import type { Db } from "@tadaboard/db";
import { database } from "./database.server.ts";
import { isId } from "./screens.server.ts";

export type StoreRow = { id: string; name: string; domain: string; colour: string; status: "CONNECTED" | "BROKEN" | "DISCONNECTED" };

export const readStores = (accountId: string, db: Db = database()): Promise<StoreRow[]> =>
  db.store.findMany({
    where: { accountId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    // Never the credential: the token stays on the server.
    select: { id: true, name: true, domain: true, colour: true, status: true },
  });

/** Returns false when the name or the colour is wrong. */
export async function saveStore(accountId: string, form: { id: unknown; name: unknown; colour: unknown }, db: Db = database()): Promise<boolean> {
  const name = typeof form.name === "string" ? form.name.trim() : "";
  const colour = typeof form.colour === "string" ? form.colour.toLowerCase() : "";
  if (name.length < 1 || name.length > 60 || !/^#[0-9a-f]{6}$/.test(colour)) return false;
  if (isId(form.id)) await db.store.updateMany({ where: { id: form.id, accountId }, data: { name, colour } });
  return true;
}
