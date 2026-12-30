import { AccessEnded, readRecentSales, refreshTokens, setWebhooks, webhookWishes, type ShopifyApp, type ShopifyTokens } from "@tadaboard/connectors";
import { decrypt, encrypt, lockShop, type Db } from "@tadaboard/db";
import { saveOldSales, type Outcome } from "./sales.ts";

// The safety check: finds the sales whose message never arrived, and the stores
// whose connection does not work any more.

const MINUTE = 60_000; // ms
const DAY = 24 * 60 * MINUTE;
const HISTORY = 60 * DAY; // Shopify gives no older order without a special permission.
const OVERLAP = 10 * MINUTE; // The list of orders at Shopify can be a little late.
const LEAVE = 2 * MINUTE; // A newer order arrives by its message, with its products and its sound.

export type CheckSettings = { app: ShopifyApp; publicUrl: string; tokenKey: string; countTestOrders: boolean };
type Announce = (outcome: Outcome) => Promise<void>;
type ShopifyStore = { id: string; domain: string; checkedAt: Date | null };

/** Reads the settings, or says which one is missing. */
export function readCheckSettings(env: Record<string, string | undefined>, countTestOrders: boolean): CheckSettings | string {
  const { SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, PUBLIC_URL, TOKEN_KEY } = env;
  if (!SHOPIFY_CLIENT_ID) return "SHOPIFY_CLIENT_ID";
  if (!SHOPIFY_CLIENT_SECRET) return "SHOPIFY_CLIENT_SECRET";
  if (!PUBLIC_URL) return "PUBLIC_URL";
  if (!TOKEN_KEY) return "TOKEN_KEY";
  return { app: { clientId: SHOPIFY_CLIENT_ID, clientSecret: SHOPIFY_CLIENT_SECRET }, publicUrl: PUBLIC_URL, tokenKey: TOKEN_KEY, countTestOrders };
}

/** Checks each connected store. A problem with one store never stops the others. */
export async function checkStores(db: Db, settings: CheckSettings, announce: Announce): Promise<void> {
  const stores = await db.store.findMany({
    where: { platform: "SHOPIFY", credential: { isNot: null } },
    select: { id: true, domain: true, checkedAt: true },
    orderBy: { id: "asc" },
  });
  for (const store of stores) {
    try {
      await checkStore(db, store, settings, announce);
      await setStatus(db, store, "CONNECTED");
    } catch (error) {
      console.error(`Safety check failed: ${store.domain}:`, (error as Error).message);
      // Only when Shopify says so. After a network problem, the next check tries again.
      if (error instanceof AccessEnded) await setStatus(db, store, "BROKEN").catch((e: Error) => console.error("Status not saved:", e.message));
    }
  }
}

async function setStatus(db: Db, { id, domain }: ShopifyStore, status: "CONNECTED" | "BROKEN") {
  // Without a credential, the merchant has just removed the app: it stays "disconnected".
  const { count } = await db.store.updateMany({ where: { id, status: { not: status }, credential: { isNot: null } }, data: { status } });
  if (count > 0) console.log(`Shopify store ${status === "BROKEN" ? "broken" : "connected again"}: ${domain}`);
}

async function checkStore(db: Db, store: ShopifyStore, settings: CheckSettings, announce: Announce): Promise<void> {
  const start = Date.now();
  const accessToken = await freshToken(db, store, settings);
  // Shopify stops sending to an address that did not answer for some hours.
  await setWebhooks(store.domain, accessToken, webhookWishes(settings.publicUrl));

  // The first check imports the history: the comparisons with yesterday are right at once.
  const since = new Date(store.checkedAt ? store.checkedAt.getTime() - OVERLAP : start - HISTORY);
  let failed = false;
  let found = 0;
  for await (const page of readRecentSales(store.domain, accessToken, since)) {
    const old = page.filter(({ order }) => Date.parse(order.createdAt) <= start - LEAVE);
    if (old.length === 0) continue;
    const { accountId, saved, problems } = await saveOldSales(db, store.domain, old, settings.countTestOrders);
    for (const problem of problems) console.error(`Safety check: not saved: ${problem}`);
    if (problems.length > 0) failed = true;
    if (saved.length === 0) continue;
    found += saved.length;
    if (store.checkedAt) console.log(`Safety check found missed sales: ${saved.join(", ")}`);
    await announce({ result: "saved", accountId, sale: null });
  }
  if (!store.checkedAt) console.log(`History imported: ${store.domain}, ${found} orders and refunds`);

  // After a failure, the next checks read the same time again, for one day at most:
  // one order that can never be saved must not make the list longer for ever.
  const checkedAt = failed ? new Date(Math.max(store.checkedAt?.getTime() ?? 0, start - DAY)) : new Date(start);
  await db.store.updateMany({ where: { id: store.id }, data: { checkedAt } });
}

/** The access token of the store. Gets a new one when it has less than 5 minutes left. */
function freshToken(db: Db, { id: storeId, domain }: ShopifyStore, { app, tokenKey }: CheckSettings): Promise<string> {
  return db.$transaction(
    async (tx) => {
      await lockShop(tx, domain);
      // Read after the lock: the merchant may have just connected again.
      const credential = await tx.credential.findUnique({ where: { storeId } });
      if (!credential) throw new Error("The app was removed");
      const old: ShopifyTokens = JSON.parse(decrypt(credential.encryptedToken, storeId, tokenKey));
      if (Date.parse(old.expiresAt) > Date.now() + 5 * MINUTE) return old.accessToken;
      const tokens = await refreshTokens(domain, old.refreshToken, app);
      // Not "savedAt": it says when the merchant connected the store, for a late uninstall message.
      await tx.credential.updateMany({ where: { storeId }, data: { encryptedToken: encrypt(JSON.stringify(tokens), storeId, tokenKey) } });
      return tokens.accessToken;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );
}
