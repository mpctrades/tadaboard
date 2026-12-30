import {
  exchangeIdToken,
  readIdToken,
  readShop,
  setWebhooks,
  StaleIdToken,
  webhookWishes,
} from "@tadaboard/connectors";
import { encrypt, lockShop, type Db } from "@tadaboard/db";
import { database } from "./database.server.ts";
import { checkNow } from "./sales-queue.server.ts";

/**
 * Called by our page inside Shopify, each time a merchant opens it. Connects the
 * store the first time, and repairs the connection the next times.
 */
export async function connectShopify(request: Request, db: Db = database(), check = checkNow): Promise<Response> {
  const { SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, PUBLIC_URL, TOKEN_KEY } = process.env;
  if (!SHOPIFY_CLIENT_ID || !SHOPIFY_CLIENT_SECRET || !PUBLIC_URL || !TOKEN_KEY) {
    console.error("Missing setting for Shopify. See .env.example");
    return new Response(null, { status: 500 });
  }
  const app = { clientId: SHOPIFY_CLIENT_ID, clientSecret: SHOPIFY_CLIENT_SECRET };
  // Shopify's script sees this header, gets a new ID token and tries once more.
  const refused = () => new Response(null, { status: 401, headers: { "X-Shopify-Retry-Invalid-Session-Request": "1" } });

  const idToken = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const domain = readIdToken(idToken, app);
  if (!domain) return refused();
  try {
    const connected = await db.$transaction(
      async (tx) => {
        // One at a time for each shop: with two open tabs, Shopify would retire the
        // token of the first one, and we could create two accounts.
        await lockShop(tx, domain);
        const tokens = await exchangeIdToken(domain, idToken, app);
        const storeId = await findOrCreateStore(tx, domain, tokens.accessToken);
        const saved = { encryptedToken: encrypt(JSON.stringify(tokens), storeId, TOKEN_KEY), savedAt: new Date() };
        await tx.credential.upsert({ where: { storeId }, create: { storeId, ...saved }, update: saved });

        const problem = await setWebhooks(domain, tokens.accessToken, webhookWishes(PUBLIC_URL)).catch((e: Error) => e);
        if (problem) console.error(`Shopify messages not set: ${domain}:`, problem.message);
        const before = await tx.store.findUniqueOrThrow({ where: { id: storeId } });
        await tx.store.update({ where: { id: storeId }, data: { status: problem ? "BROKEN" : "CONNECTED" } });
        // A new store has no history yet. A store that was away has missed sales.
        return { ok: !problem, behind: !before.checkedAt || before.status !== "CONNECTED" };
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
    if (connected.behind) await check();
    if (!connected.ok) return new Response(null, { status: 502 });
    console.log(`Shopify store connected: ${domain}`);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof StaleIdToken) return refused();
    console.error(`Shopify store not connected: ${domain}:`, (error as Error).message);
    return new Response(null, { status: 502 });
  }
}

type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];

async function findOrCreateStore(tx: Transaction, domain: string, accessToken: string): Promise<string> {
  // A known store keeps its account, name and colour: the user may have changed them.
  const known = await tx.store.findUnique({ where: { platform_domain: { platform: "SHOPIFY", domain } } });
  if (known) return known.id;
  const { name, timeZone, currency } = await readShop(domain, accessToken);
  const account = { create: { name, timeZone, currency } };
  return (await tx.store.create({ data: { platform: "SHOPIFY", domain, name, colour: "#ffc83d", account } })).id;
}

/**
 * The merchant removed the app: forgets the token. The sales stay until Shopify
 * asks to erase them, 48 hours later (A3-2).
 */
export async function disconnectShopify(domain: string, removedAt: Date, db: Db = database()): Promise<void> {
  const store = { platform: "SHOPIFY", domain } as const;
  const [, { count }] = await db.$transaction([
    // The message can arrive late, after a new installation: the newer token must stay.
    db.credential.deleteMany({ where: { store, savedAt: { lt: removedAt } } }),
    db.store.updateMany({ where: { ...store, credential: null }, data: { status: "DISCONNECTED" } }),
  ]);
  if (count > 0) console.log(`Shopify store disconnected: ${domain}`);
}
