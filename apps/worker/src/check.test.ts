import { randomBytes } from "node:crypto";
import { webhookWishes } from "@tadaboard/connectors";
import { decrypt, encrypt, type Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { checkStores, readCheckSettings, type CheckSettings } from "./check.ts";
import { handleSale, type Outcome } from "./sales.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString();
const tokenKey = randomBytes(32).toString("base64");
const publicUrl = "https://tadaboard.example.com";
const settings: CheckSettings = { app: { clientId: "client1", clientSecret: "test-secret" }, publicUrl, tokenKey, countTestOrders: false };

// A small Shopify with 2 orders on each page.
type Webhook = ReturnType<typeof webhookWishes>[number] & { id: string };
const won = (amount: number) => ({ amount: `${amount}.0`, currencyCode: "KRW" });
const order = (id: number, minutes: number, amount = 10_000, refunds: object[] = []) => ({
  id: `gid://shopify/Order/${id}`, createdAt: ago(minutes), cancelledAt: null as string | null, test: false, sourceName: "web",
  originalTotalPriceSet: { shopMoney: won(amount), presentmentMoney: won(amount) }, shippingAddress: { countryCodeV2: "KR" }, refunds,
});
const refund = (id: number, amount: number, status = "SUCCESS") => ({
  id: `gid://shopify/Refund/${id}`, createdAt: ago(5), transactions: { nodes: [{ kind: "REFUND", status, amountSet: { presentmentMoney: won(amount) } }] },
});
let orders: ReturnType<typeof order>[];
let webhooks: Webhook[];
let validToken: string;
let tokenStatus: number;
let down: string | null; // The domain that does not answer.
let busy: number; // How many times Shopify says "too many requests".
let refreshes: string[];
let searches: string[];

async function fakeShopify(url: string, init: RequestInit): Promise<Response> {
  if (new URL(url).hostname === down) return new Response(null, { status: 503 });
  if (url.endsWith("/admin/oauth/access_token")) {
    const form = init.body as URLSearchParams;
    refreshes.push(`${form.get("grant_type")} ${form.get("refresh_token")}`);
    if (tokenStatus !== 200) return Response.json({ error: "invalid_grant" }, { status: tokenStatus });
    validToken = "access2";
    return Response.json({ access_token: "access2", refresh_token: "refresh2", expires_in: 3600, refresh_token_expires_in: 7776000 });
  }
  if (new Headers(init.headers).get("X-Shopify-Access-Token") !== validToken) return new Response(null, { status: 401 });
  const { query, variables } = JSON.parse(init.body as string);
  if (query.includes("webhookSubscriptions(")) return Response.json({ data: { webhookSubscriptions: { nodes: webhooks } } });
  if (query.includes("webhookSubscriptionCreate")) {
    webhooks.push({ id: `${webhooks.length}`, topic: variables.topic, ...variables.input });
    return Response.json({ data: { result: { userErrors: [] } } });
  }
  if (busy > 0) return busy-- % 2 ? Response.json({ errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }] }) : new Response(null, { status: 429 });
  searches.push(variables.search);
  const from = Number(variables.after ?? 0);
  const pageInfo = { hasNextPage: from + 2 < orders.length, endCursor: `${from + 2}` };
  return Response.json({ data: { orders: { pageInfo, nodes: orders.slice(from, from + 2) } } });
}

const connectedAt = new Date(Date.now() - 3 * 24 * 60 * MINUTE);
async function addStore(name: string, minutesLeft = 60) {
  const domain = `${name}.myshopify.com`;
  const store = { platform: "SHOPIFY", domain, name, colour: "#ffc83d", createdAt: connectedAt } as const;
  const { stores } = await db.account.create({ data: { name, timeZone: "UTC", currency: "KRW", stores: { create: store } }, include: { stores: true } });
  const { id } = stores[0]!;
  const tokens = { accessToken: "access1", expiresAt: ago(-minutesLeft), refreshToken: "refresh1", refreshExpiresAt: ago(-9999) };
  await db.credential.create({ data: { storeId: id, savedAt: connectedAt, encryptedToken: encrypt(JSON.stringify(tokens), id, tokenKey) } });
  return id;
}
const find = (id: string) => db.store.findUniqueOrThrow({ where: { id }, include: { credential: true } });
const total = async () => (await db.dailyTotal.findMany()).reduce((sum, { amount }) => sum + Number(amount), 0);

let told: Outcome[];
const check = () => checkStores(db, settings, async (outcome) => void told.push(outcome));
let logs: string;
beforeEach(async () => {
  await db.account.deleteMany();
  orders = [];
  webhooks = webhookWishes(publicUrl).map((wish, i) => ({ ...wish, id: `${i}` }));
  validToken = "access1";
  tokenStatus = 200;
  down = null;
  busy = 0;
  [refreshes, searches, told, logs] = [[], [], [], ""];
  vi.stubGlobal("fetch", fakeShopify);
  for (const level of ["log", "error"] as const) vi.spyOn(console, level).mockImplementation((...parts) => void (logs += `${parts.join(" ")}\n`));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("missed orders are found on all the pages, once, and the screens are told", async () => {
  const id = await addStore("seoul");
  orders = [order(1, 30), order(2, 20), order(3, 10)];
  await check();
  expect(await total()).toBe(30_000);
  expect(told.map(({ sale }) => sale)).toEqual([null, null]); // One quiet message for each page.
  await check();
  expect(await total()).toBe(30_000);
  expect(told).toHaveLength(2);
  // The first check reads 60 days, the second one starts 10 minutes before the first check.
  const [first, , second] = searches.map((search) => Date.parse(/'(.*)'/.exec(search)![1]!));
  expect(Math.abs(first! - (Date.now() - 60 * DAY))).toBeLessThan(MINUTE);
  expect(Math.abs(second! - (Date.now() - 10 * MINUTE))).toBeLessThan(MINUTE);
  expect((await find(id)).checkedAt).not.toBeNull();
});

test("the history of a new store is in the right days, in its time zone", async () => {
  const id = await addStore("seoul");
  await db.account.updateMany({ data: { timeZone: "Asia/Seoul" } });
  // 23:59 and 00:01 in Seoul, 10 and 9 days ago.
  const midnight = new Date(Math.floor(Date.now() / DAY) * DAY - 10 * DAY - 9 * 60 * MINUTE).getTime();
  const at = (minutes: number) => (midnight + minutes * MINUTE - Date.now()) / -MINUTE;
  const returned = { ...refund(1, 4_000), createdAt: new Date(midnight + 5 * MINUTE).toISOString() };
  orders = [order(1, at(-1), 10_000, [returned]), order(2, at(1), 20_000), order(3, at(2), 5_000), { ...order(4, at(3), 7_000), test: true }];
  await check();
  const days = await db.dailyTotal.findMany({ where: { storeId: id }, orderBy: { day: "asc" } });
  expect(days.map(({ amount, orders }) => [Number(amount), orders])).toEqual([[10_000, 1], [21_000, 2]]);
  expect(days[1]!.day.getTime()).toBe(Math.floor(Date.now() / DAY) * DAY - 10 * DAY);
  expect(logs).toContain("History imported: seoul.myshopify.com, 5 orders and refunds");
});

test("the import and a new sale at the same moment are both counted", async () => {
  await addStore("seoul");
  orders = Array.from({ length: 20 }, (_, i) => order(i + 1, 30));
  const incoming = (id: number) =>
    handleSale(db, { platform: "shopify", storeDomain: "seoul.myshopify.com", type: "order", order: { externalId: `gid://shopify/Order/${id}`, amount: { minor: 1, currency: "KRW" }, shopAmount: { minor: 1, currency: "KRW" }, country: null, channel: "online", test: false, items: [], createdAt: ago(30) } }, false);
  await Promise.all([check(), ...Array.from({ length: 10 }, (_, i) => incoming(100 + i))]);
  expect(await total()).toBe(200_010);
});

test("waits when Shopify says that we ask too much", async () => {
  await addStore("seoul");
  orders = [order(1, 30)];
  busy = 2;
  await check();
  expect(await db.order.count()).toBe(1);
}, 10_000);

test("a very new order is left to its message", async () => {
  await addStore("seoul");
  orders = [order(1, 1)];
  await check();
  expect(await db.order.count()).toBe(0);
});

test("missed refunds are found, also when they are pending", async () => {
  await addStore("seoul");
  orders = [order(1, 30, 10_000, [refund(1, 3_000), refund(2, 1_000, "PENDING"), refund(3, 500, "FAILURE")])];
  await check();
  await check();
  expect(await db.refund.count()).toBe(2);
  expect(await total()).toBe(6_000);
});

test("a missed cancellation is found, for a known order and for a new one", async () => {
  await addStore("seoul");
  orders = [order(1, 30), order(2, 20)];
  await check();
  expect(await total()).toBe(20_000);
  told = [];
  orders = [{ ...orders[0]!, cancelledAt: ago(5) }, orders[1]!];
  await check();
  await check();
  expect(await total()).toBe(10_000);
  expect(told.map(({ sale }) => sale)).toEqual([null]);
  orders = [{ ...order(3, 10, 10_000, [refund(1, 4_000)]), cancelledAt: ago(5) }];
  await check();
  expect(await total()).toBe(10_000);
  expect(await db.order.count({ where: { cancelledAt: { not: null } } })).toBe(2);
});

test("an old token is renewed before the check, and the date of the connection stays", async () => {
  const id = await addStore("seoul", 4);
  orders = [order(1, 30)];
  await check();
  await check();
  expect(refreshes).toEqual(["refresh_token refresh1"]);
  expect(await db.order.count()).toBe(1);
  const { credential } = await find(id);
  expect(JSON.parse(decrypt(credential!.encryptedToken, id, tokenKey))).toMatchObject({ accessToken: "access2", refreshToken: "refresh2" });
  expect(credential!.savedAt).toEqual(connectedAt);
});

test("a store is broken when Shopify ends our access, and connected again when it works", async () => {
  const id = await addStore("seoul", 4);
  tokenStatus = 401;
  await check();
  expect(await find(id)).toMatchObject({ status: "BROKEN", checkedAt: null });
  tokenStatus = 200;
  await check();
  expect((await find(id)).status).toBe("CONNECTED");
  validToken = "another";
  await check();
  expect((await find(id)).status).toBe("BROKEN");
  expect(logs).not.toMatch(/access\d|refresh\d/);
});

test("a store that does not answer is not broken, and does not stop the others", async () => {
  const [seoul, busan] = [await addStore("seoul"), await addStore("busan")];
  orders = [order(1, 30)];
  down = "seoul.myshopify.com";
  await check();
  expect(await find(seoul)).toMatchObject({ status: "CONNECTED", checkedAt: null });
  expect((await find(busan)).checkedAt).not.toBeNull();
  down = null;
  await check();
  expect(await db.order.count({ where: { storeId: seoul } })).toBe(1);
});

test("a missing message is asked again", async () => {
  await addStore("seoul");
  webhooks = webhooks.filter(({ topic }) => topic !== "ORDERS_CREATE");
  await check();
  expect(webhooks.map(({ topic }) => topic).sort()).toEqual(["APP_UNINSTALLED", "ORDERS_CANCELLED", "ORDERS_CREATE", "REFUNDS_CREATE"]);
});

test("one sale that cannot be saved does not stop the others, and is read again for one day only", async () => {
  const id = await addStore("seoul");
  const wrong = refund(1, 1_000);
  wrong.transactions.nodes[0]!.amountSet.presentmentMoney = { amount: "1.00", currencyCode: "EUR" };
  orders = [order(1, 30, 10_000, [wrong]), order(2, 20)];
  await check();
  expect(await db.order.count()).toBe(2);
  const { checkedAt } = await find(id);
  expect(Math.abs(Date.now() - 24 * 60 * MINUTE - checkedAt!.getTime())).toBeLessThan(MINUTE);
});

test("a store without the app is not checked", async () => {
  const id = await addStore("seoul");
  await db.credential.deleteMany();
  await db.store.update({ where: { id }, data: { status: "DISCONNECTED" } });
  await check();
  expect(searches).toEqual([]);
  expect((await find(id)).status).toBe("DISCONNECTED");
});

test("says which setting is missing", () => {
  const all = { SHOPIFY_CLIENT_ID: "a", SHOPIFY_CLIENT_SECRET: "b", PUBLIC_URL: "c", TOKEN_KEY: "d" };
  expect(readCheckSettings({ ...all, TOKEN_KEY: "" }, false)).toBe("TOKEN_KEY");
  expect(readCheckSettings(all, true)).toMatchObject({ tokenKey: "d", countTestOrders: true });
});
