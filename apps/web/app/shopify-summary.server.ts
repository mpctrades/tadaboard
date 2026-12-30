import type { Db } from "@tadaboard/db";
import { database } from "./database.server.ts";
import { readMerchant } from "./merchant.server.ts";
import { readScreens } from "./screens.server.ts";

export type Summary = { plan: "SOLO" | "MULTI" | "PRO"; hasOwner: boolean; screens: number; online: number };

/**
 * What our page inside Shopify shows. Everyone who can open the app in Shopify sees
 * it, also people outside the team: no e-mail, no name and no sales here.
 */
export async function readSummary(request: Request, db: Db = database()): Promise<Response> {
  const store = await readMerchant(request, db);
  if (store instanceof Response) return store;
  const [account, screens] = await Promise.all([
    db.account.findUniqueOrThrow({ where: { id: store.accountId }, select: { plan: true, _count: { select: { users: true } } } }),
    readScreens(store.accountId, db),
  ]);
  const summary: Summary = {
    plan: account.plan,
    hasOwner: account._count.users > 0,
    screens: screens.length,
    online: screens.filter(({ online }) => online).length,
  };
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}
