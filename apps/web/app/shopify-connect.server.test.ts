import { createHmac, randomBytes } from "node:crypto";
import { decrypt, type Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { connectShopify, disconnectShopify } from "./shopify-connect.server.ts";
import { receiveUninstall } from "./shopify-webhook.server.ts";

const domain = "demo.myshopify.com";
const secret = "test-secret";
const tokenKey = randomBytes(32).toString("base64");

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

// A small Shopify: gives a new token each time, and remembers its webhooks.
type Webhook = { id: string; topic: string; uri: string; includeFields: string[] };
let webhooks: Webhook[];
let exchanges: number;
let exchangeStatus: number;
let webhookError: string | null;
let logs: string;

async function fakeShopify(url: string, init: RequestInit): Promise<Response> {
  if (url === `https://${domain}/admin/oauth/access_token`) {
    if (exchangeStatus !== 200) return new Response("{}", { status: exchangeStatus });
    exchanges++;
    const form = init.body as URLSearchParams;
    if (form.get("expiring") !== "1") throw new Error("Shopify needs expiring tokens");
    return Response.json({
      access_token: `shpat_access${exchanges}`,
      refresh_token: `shprt_refresh${exchanges}`,
      expires_in: 3600,
      refresh_token_expires_in: 7776000,
    });
  }
  if (url !== `https://${domain}/admin/api/2026-10/graphql.json`) throw new Error(`Unexpected address: ${url}`);
  if (new Headers(init.headers).get("X-Shopify-Access-Token") !== `shpat_access${exchanges}`) {
    return new Response(null, { status: 401 });
  }
  const { query, variables } = JSON.parse(init.body as string);
  if (query.includes("shop {")) {
    return Response.json({ data: { shop: { name: "Demo Shop", currencyCode: "KRW", ianaTimezone: "Asia/Seoul" } } });
  }
  if (query.includes("webhookSubscriptions(")) return Response.json({ data: { webhookSubscriptions: { nodes: webhooks } } });
  const userErrors = webhookError ? [{ message: webhookError }] : [];
  if (query.includes("webhookSubscriptionDelete")) webhooks = webhooks.filter(({ id }) => id !== variables.id);
  else if (!webhookError) webhooks.push({ id: `${Math.random()}`, topic: variables.topic, ...variables.input });
  return Response.json({ data: { result: { userErrors } } });
}

beforeEach(async () => {
  await db.account.deleteMany();
  webhooks = [];
  exchanges = 0;
  exchangeStatus = 200;
  webhookError = null;
  logs = "";
  vi.stubGlobal("fetch", fakeShopify);
  vi.stubEnv("SHOPIFY_CLIENT_ID", "client-1");
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", secret);
  vi.stubEnv("PUBLIC_URL", "https://tadaboard.example.com");
  vi.stubEnv("TOKEN_KEY", tokenKey);
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...parts) => void (logs += parts.join(" ")));
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function idToken(key = secret) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const seconds = Date.now() / 1000;
  const claims = { iss: `https://${domain}/admin`, dest: `https://${domain}`, aud: "client-1", nbf: seconds - 5, exp: seconds + 55 };
  const text = `${encode({ alg: "HS256" })}.${encode(claims)}`;
  return `${text}.${createHmac("sha256", key).update(text).digest("base64url")}`;
}
const open = async (token = idToken()) =>
  (await connectShopify(new Request("https://x/", { method: "POST", headers: { Authorization: `Bearer ${token}` } }), db, async () => void checks++)).status;
let checks = 0;
const stores = () => db.store.findMany({ include: { credential: true, account: true } });

test("the history is asked at the first connection, and after a time away, not each time", async () => {
  checks = 0;
  await open();
  expect(checks).toBe(1);
  await db.store.updateMany({ data: { checkedAt: new Date() } });
  await open();
  expect(checks).toBe(1);
  await db.store.updateMany({ data: { status: "DISCONNECTED" } });
  await open();
  expect(checks).toBe(2);
});

test("install: creates the account and the store, encrypts the tokens, turns the messages on", async () => {
  expect(await open()).toBe(204);
  const [store, ...others] = await stores();
  expect(others).toEqual([]);
  expect(store).toMatchObject({
    domain,
    name: "Demo Shop",
    status: "CONNECTED",
    account: { name: "Demo Shop", currency: "KRW", timeZone: "Asia/Seoul" },
  });
  expect(JSON.stringify(store)).not.toMatch(/shpat|shprt/);
  const tokens = JSON.parse(decrypt(store!.credential!.encryptedToken, store!.id, tokenKey));
  expect(tokens).toMatchObject({ accessToken: "shpat_access1", refreshToken: "shprt_refresh1" });
  expect(webhooks.map(({ topic, uri }) => `${topic} ${uri}`)).toEqual([
    "ORDERS_CREATE https://tadaboard.example.com/webhooks/shopify/orders-create",
    "ORDERS_CANCELLED https://tadaboard.example.com/webhooks/shopify/orders-cancelled",
    "REFUNDS_CREATE https://tadaboard.example.com/webhooks/shopify/refunds-create",
    "APP_UNINSTALLED https://tadaboard.example.com/webhooks/shopify/app-uninstalled",
  ]);
  expect(webhooks.every(({ includeFields }) => includeFields.length > 0)).toBe(true);
  expect(logs).not.toMatch(/shpat|shprt|test-secret/);
});

test("opening the page again renews the token, and keeps what the user changed", async () => {
  await open();
  await db.store.updateMany({ data: { name: "My name" } });
  await db.account.updateMany({ data: { timeZone: "Europe/Paris" } });
  webhooks[0]!.uri = "https://old.example.com/webhooks/shopify/orders-create";
  webhooks.pop();
  expect(await open()).toBe(204);
  const [store, ...others] = await stores();
  expect(others).toEqual([]);
  expect(store).toMatchObject({ name: "My name", account: { timeZone: "Europe/Paris" } });
  expect(decrypt(store!.credential!.encryptedToken, store!.id, tokenKey)).toContain("shpat_access2");
  expect(webhooks.map(({ topic }) => topic).sort()).toEqual(["APP_UNINSTALLED", "ORDERS_CANCELLED", "ORDERS_CREATE", "REFUNDS_CREATE"]);
  expect(JSON.stringify(webhooks)).not.toContain("old.example.com");
});

test("two tabs at the same moment make one store, one set of messages and the newest token", async () => {
  expect(await Promise.all([open(), open(), open()])).toEqual([204, 204, 204]);
  const [store, ...others] = await stores();
  expect(others).toEqual([]);
  expect(await db.account.count()).toBe(1);
  expect(webhooks).toHaveLength(4);
  expect(decrypt(store!.credential!.encryptedToken, store!.id, tokenKey)).toContain("shpat_access3");
});

test("a false or old ID token saves nothing, and asks for a new one", async () => {
  expect(await open(idToken("wrong"))).toBe(401);
  expect(exchanges).toBe(0);
  exchangeStatus = 400;
  expect(await open()).toBe(401);
  expect(await stores()).toEqual([]);
});

test("a problem at Shopify is not hidden", async () => {
  exchangeStatus = 500;
  expect(await open()).toBe(502);
  expect(await stores()).toEqual([]);
  exchangeStatus = 200;
  webhookError = "Address is not allowed";
  expect(await open()).toBe(502);
  expect(await stores()).toMatchObject([{ status: "BROKEN" }]);
  webhookError = null;
  expect(await open()).toBe(204);
  expect(await stores()).toMatchObject([{ status: "CONNECTED" }]);
});

const uninstall = (at: Date, key = secret, body = JSON.stringify({ myshopify_domain: domain })) =>
  receiveUninstall(
    new Request("https://x/", {
      method: "POST",
      body,
      headers: {
        "X-Shopify-Hmac-Sha256": createHmac("sha256", key).update(body).digest("base64"),
        "X-Shopify-Triggered-At": at.toISOString(),
      },
    }),
    (shop, time) => disconnectShopify(shop, time, db),
  ).then(({ status }) => status);
const later = () => new Date(Date.now() + 1000);

test("uninstall: deletes the token. Reinstall: the same store comes back with its sales", async () => {
  await open();
  const [before] = await stores();
  await db.dailyTotal.create({ data: { storeId: before!.id, day: new Date("2027-01-20"), amount: 10_000, currency: "KRW", orders: 1 } });
  expect(await uninstall(later())).toBe(200);
  expect(await uninstall(later())).toBe(200);
  expect(await stores()).toMatchObject([{ status: "DISCONNECTED", credential: null }]);

  webhooks = []; // Shopify removes them with the app.
  expect(await open()).toBe(204);
  expect(await stores()).toMatchObject([{ id: before!.id, status: "CONNECTED" }]);
  expect(await db.dailyTotal.count()).toBe(1);
  expect(webhooks).toHaveLength(4);
});

test("an old uninstall message does not disconnect a store installed again", async () => {
  const removedAt = new Date(Date.now() - 60_000);
  await open();
  expect(await uninstall(removedAt)).toBe(200);
  expect(await stores()).toMatchObject([{ status: "CONNECTED", credential: {} }]);
});

test("a false uninstall message is refused", async () => {
  await open();
  expect(await uninstall(later(), "wrong")).toBe(401);
  expect(await uninstall(later(), secret, "{}")).toBe(422);
  expect(await stores()).toMatchObject([{ status: "CONNECTED" }]);
});
