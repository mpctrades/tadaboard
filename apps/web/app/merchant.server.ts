import { readIdToken } from "@tadaboard/connectors";
import type { Db } from "@tadaboard/db";

// For the forms of our page inside Shopify.

/** The store of the merchant who sends this form, or the answer to give when Shopify did not sign it. */
export async function readMerchant(request: Request, db: Db): Promise<{ id: string; accountId: string } | Response> {
  const { SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET } = process.env;
  if (!SHOPIFY_CLIENT_ID || !SHOPIFY_CLIENT_SECRET) throw new Error("Missing setting for Shopify. See .env.example");
  const idToken = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const domain = readIdToken(idToken, { clientId: SHOPIFY_CLIENT_ID, clientSecret: SHOPIFY_CLIENT_SECRET });
  if (!domain) return new Response(null, { status: 401, headers: { "X-Shopify-Retry-Invalid-Session-Request": "1" } });
  const store = await db.store.findUnique({ where: { platform_domain: { platform: "SHOPIFY", domain } } });
  return store ?? new Response(null, { status: 401 });
}

/** Reads one text of a small JSON body. */
export async function readText(request: Request, name: string): Promise<string | null> {
  if (!(Number(request.headers.get("Content-Length") ?? Infinity) <= 1000)) return null;
  try {
    const value = (await request.json())?.[name];
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}
