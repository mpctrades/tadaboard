import { createHmac, timingSafeEqual } from "node:crypto";

// How a shop gives us access: shopify.dev, "Get access tokens without a template".

const API_VERSION = "2026-10";
const SHOP = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

export type ShopifyApp = { clientId: string; clientSecret: string };
export type ShopifyTokens = { accessToken: string; expiresAt: string; refreshToken: string; refreshExpiresAt: string };
export type ShopifyShop = { name: string; currency: string; timeZone: string };
export type WebhookWish = { topic: string; uri: string; includeFields: string[] };

/** Shopify refused the ID token. A new one repairs it: they live one minute. */
export class StaleIdToken extends Error {}

/** Shopify ended our access: the merchant must open the app again. Trying again does not help. */
export class AccessEnded extends Error {}

export const isShopDomain = (domain: unknown): domain is string => typeof domain === "string" && SHOP.test(domain);

/** Checks the ID token of the page inside Shopify. Returns the shop, or null when it is not valid. */
export function readIdToken(token: string, app: ShopifyApp, now = Date.now()): string | null {
  if (!app.clientId || !app.clientSecret) throw new Error("The Shopify client id or secret is empty");
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const [header = "", payload = "", signature = ""] = token.split(".");
  const expected = createHmac("sha256", app.clientSecret).update(`${header}.${payload}`).digest();
  const received = Buffer.from(signature, "base64url");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try {
    const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    const { exp, nbf, aud, iss, dest } = read(payload);
    const shop = String(dest).replace("https://", "");
    const seconds = now / 1000;
    const valid =
      read(header).alg === "HS256" &&
      exp > seconds &&
      nbf <= seconds + 5 && // Two clocks are never exactly the same.
      aud === app.clientId &&
      isShopDomain(shop) &&
      dest === `https://${shop}` &&
      iss === `https://${shop}/admin`;
    return valid ? shop : null;
  } catch {
    return null;
  }
}

/** Exchanges the ID token for tokens that work without the merchant. The first lasts 1 hour, the second 90 days. */
export async function exchangeIdToken(shop: string, idToken: string, app: ShopifyApp): Promise<ShopifyTokens> {
  const response = await askToken(shop, app, {
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: idToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
    requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
    expiring: "1",
  });
  if (response.status === 400) throw new StaleIdToken("Shopify refused the ID token");
  return readTokens(response);
}

/**
 * Gets new tokens before the first one expires. One at a time for each shop. After a
 * network problem, the same refresh token still works.
 */
export async function refreshTokens(shop: string, refreshToken: string, app: ShopifyApp): Promise<ShopifyTokens> {
  const response = await askToken(shop, app, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (response.status === 401) throw new AccessEnded("Shopify refused the refresh token");
  return readTokens(response);
}

const askToken = (shop: string, app: ShopifyApp, grant: Record<string, string>) =>
  fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, ...grant }),
    signal: AbortSignal.timeout(10_000),
  });

async function readTokens(response: Response): Promise<ShopifyTokens> {
  if (!response.ok) throw new Error(`Shopify gave no token: ${response.status}`);
  const body = (await response.json()) as Record<string, unknown>;
  const { access_token, refresh_token, expires_in, refresh_token_expires_in } = body;
  if (typeof access_token !== "string" || typeof refresh_token !== "string" || !expires_in || !refresh_token_expires_in) {
    throw new Error("Shopify sent no expiring token");
  }
  const after = (seconds: unknown) => new Date(Date.now() + Number(seconds) * 1000).toISOString();
  return {
    accessToken: access_token,
    expiresAt: after(expires_in),
    refreshToken: refresh_token,
    refreshExpiresAt: after(refresh_token_expires_in),
  };
}

/** Asks the API. When Shopify says that we ask too much, waits and tries again, for about 20 seconds at most. */
export async function ask<T>(shop: string, accessToken: string, query: string, variables: object = {}): Promise<T> {
  for (let tries = 1; ; tries++) {
    const answer = await askOnce<T>(shop, accessToken, query, variables);
    if (answer !== "too much") return answer;
    if (tries === 10) throw new Error("Shopify API: too many requests");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function askOnce<T>(shop: string, accessToken: string, query: string, variables: object): Promise<T | "too much"> {
  const response = await fetch(`https://${shop}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": accessToken },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) throw new AccessEnded("Shopify refused the access token");
  if (response.status === 429) return "too much";
  if (!response.ok) throw new Error(`Shopify API answered ${response.status}`);
  const { data, errors } = (await response.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };
  if (errors?.some(({ extensions }) => extensions?.code === "THROTTLED")) return "too much";
  if (errors || !data) throw new Error(`Shopify API error: ${errors?.map(({ message }) => message).join(", ")}`);
  return data;
}

export async function readShop(shop: string, accessToken: string): Promise<ShopifyShop> {
  const { shop: found } = await ask<{ shop: { name: string; currencyCode: string; ianaTimezone: string } }>(
    shop,
    accessToken,
    "{ shop { name currencyCode ianaTimezone } }",
  );
  return { name: found.name, currency: found.currencyCode, timeZone: found.ianaTimezone };
}

/** Makes the messages of this shop match the wishes: creates what is missing, removes what is old. */
export async function setWebhooks(shop: string, accessToken: string, wishes: WebhookWish[]): Promise<void> {
  const key = (w: WebhookWish) => JSON.stringify([w.topic, w.uri, [...w.includeFields].sort()]);
  const { webhookSubscriptions } = await ask<{ webhookSubscriptions: { nodes: (WebhookWish & { id: string })[] } }>(
    shop,
    accessToken,
    "{ webhookSubscriptions(first: 100) { nodes { id topic uri includeFields } } }",
  );
  const wanted = new Set(wishes.map(key));
  for (const old of webhookSubscriptions.nodes.filter((node) => !wanted.has(key(node)))) {
    const { result } = await ask<Result>(
      shop,
      accessToken,
      "mutation ($id: ID!) { result: webhookSubscriptionDelete(id: $id) { userErrors { message } } }",
      { id: old.id },
    );
    check(result);
  }
  const present = new Set(webhookSubscriptions.nodes.map(key));
  for (const { topic, uri, includeFields } of wishes.filter((wish) => !present.has(key(wish)))) {
    const { result } = await ask<Result>(
      shop,
      accessToken,
      `mutation ($topic: WebhookSubscriptionTopic!, $input: WebhookSubscriptionInput!) {
        result: webhookSubscriptionCreate(topic: $topic, webhookSubscription: $input) { userErrors { message } }
      }`,
      { topic, input: { uri, includeFields } },
    );
    check(result);
  }
}

type Result = { result: { userErrors: { message: string }[] } };
function check({ userErrors }: Result["result"]) {
  if (userErrors.length > 0) throw new Error(`Shopify webhook refused: ${userErrors.map((e) => e.message).join(", ")}`);
}
