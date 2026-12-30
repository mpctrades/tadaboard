import {
  exchangeIdToken,
  readIdToken,
  readShop,
  setWebhooks,
  StaleIdToken,
  type WebhookWish,
} from "@tadaboard/connectors";
import { encrypt, openDb, type Db } from "@tadaboard/db";

let shared: Db | undefined;
export function database(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing setting: DATABASE_URL. See .env.example");
  return (shared ??= openDb(url));
}

/** The messages we ask for, with only the fields we read. The full ones hold customer data. */
export function webhookWishes(publicUrl: string): WebhookWish[] {
  const to = (path: string) => new URL(`/webhooks/shopify/${path}`, publicUrl).href;
  return [
    {
      topic: "ORDERS_CREATE",
      uri: to("orders-create"),
      includeFields: ["admin_graphql_api_id", "created_at", "test", "source_name", "total_price_set", "shipping_address.country_code"],
    },
    {
      topic: "REFUNDS_CREATE",
      uri: to("refunds-create"),
      includeFields: [
        "admin_graphql_api_id",
        "order_id",
        "created_at",
        "transactions.kind",
        "transactions.status",
        "transactions.amount",
        "transactions.currency",
      ],
    },
    { topic: "APP_UNINSTALLED", uri: to("app-uninstalled"), includeFields: ["myshopify_domain"] },
  ];
}

/**
 * Called by our page inside Shopify, each time a merchant opens it. Connects the
 * store the first time, and repairs the connection the next times.
 */
export async function connectShopify(request: Request, db: Db = database()): Promise<Response> {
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
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`shopify:${domain}`}, 0))`;
        const tokens = await exchangeIdToken(domain, idToken, app);
        const storeId = await findOrCreateStore(tx, domain, tokens.accessToken);
        const saved = { encryptedToken: encrypt(JSON.stringify(tokens), storeId, TOKEN_KEY), savedAt: new Date() };
        await tx.credential.upsert({ where: { storeId }, create: { storeId, ...saved }, update: saved });

        const problem = await setWebhooks(domain, tokens.accessToken, webhookWishes(PUBLIC_URL)).catch((e: Error) => e);
        if (problem) console.error(`Shopify messages not set: ${domain}:`, problem.message);
        await tx.store.update({ where: { id: storeId }, data: { status: problem ? "BROKEN" : "CONNECTED" } });
        return !problem;
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
    if (!connected) return new Response(null, { status: 502 });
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
