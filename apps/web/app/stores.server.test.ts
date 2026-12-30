import { changeTimeZone, readTotals, type Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { listenToAccount } from "./live.server.ts";
import { findUser, openLink, readLink, requestShopLogin } from "./login.server.ts";
import { readStores, saveStore } from "./stores.server.ts";
import { hashToken, streamToScreen } from "./tv-stream.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

type Shop = { id: string; accountId: string };
const addShop = async (name: string, timeZone: string, currency = "KRW"): Promise<Shop> => {
  const store = { platform: "SHOPIFY", domain: `${name}.myshopify.com`, name, colour: "#ffc83d" } as const;
  const { stores } = await db.account.create({ data: { name, timeZone, currency, stores: { create: store } }, include: { stores: true } });
  return stores[0]!;
};
const addOrder = (storeId: string, amount: number, createdAt: string) =>
  db.order.create({
    data: {
      storeId, externalId: randomUUID(), amount, currency: "KRW", displayAmount: amount, displayCurrency: "KRW",
      channel: "ONLINE", isTest: false, createdAt,
    },
  });

let seoul: Shop;
let busan: Shop;
let owner: string;
let mails: string[];
beforeEach(async () => {
  await db.account.deleteMany();
  seoul = await addShop("seoul", "Asia/Seoul");
  busan = await addShop("busan", "Europe/Paris");
  owner = `owner-${randomUUID()}@example.com`;
  await db.user.create({ data: { email: owner, role: "OWNER", accountId: seoul.accountId } });
  mails = [];
  vi.spyOn(console, "log").mockImplementation((text) => void mails.push(text));
});
afterEach(() => vi.restoreAllMocks());

const askLink = async (shop: Shop) => {
  expect(await requestShopLogin(shop, owner, "en", db)).toBe("sent");
  return /token=([\w-]+)/.exec(mails.at(-1)!)![1]!;
};

test("a second store joins the account of the owner, with its sales in the right day", async () => {
  await addOrder(seoul.id, 1000, "2027-01-20T03:00:00Z");
  await addOrder(busan.id, 500, "2027-01-19T20:00:00Z"); // The 19th in Paris, the 20th in Seoul.
  await db.$transaction((tx) => changeTimeZone(tx, seoul.accountId, "Asia/Seoul", false));
  const token = await askLink(busan);
  expect(await readLink(token, db)).toEqual({ email: owner, store: "busan", currencies: null });
  const cookie = await openLink(token, db);
  expect(await findUser(new Request("https://x/", { headers: { Cookie: cookie! } }), db)).toMatchObject({ accountId: seoul.accountId });
  expect((await readStores(seoul.accountId, db)).map(({ name }) => name)).toEqual(["seoul", "busan"]);
  const { totals } = await readTotals(db, seoul.accountId, new Date("2027-01-20T05:00:00Z"));
  expect(totals).toMatchObject({ today: 1500, orders: 2 });
  expect(await db.account.count()).toBe(1);
});

test("a store that has its own owner never moves", async () => {
  const token = await askLink(busan);
  await db.user.create({ data: { email: `b-${randomUUID()}@example.com`, role: "OWNER", accountId: busan.accountId } });
  expect(await openLink(token, db)).toBeNull();
  expect(await requestShopLogin(busan, owner, "en", db)).toBe("ask-owner");
  expect((await readStores(busan.accountId, db)).map(({ name }) => name)).toEqual(["busan"]);
});

test("a store with another currency does not join yet, and nothing changes", async () => {
  const paris = await addShop("paris", "Europe/Paris", "EUR");
  const token = await askLink(paris);
  expect(await readLink(token, db)).toEqual({ email: owner, store: "paris", currencies: ["EUR", "KRW"] });
  expect(await openLink(token, db)).toBeNull();
  expect(await readStores(paris.accountId, db)).toHaveLength(1);
});

test("the TVs of the store come too: they connect again, and are not removed", async () => {
  await db.screen.create({ data: { accountId: busan.accountId, name: "TV 1", themeId: "aurora", tokenHash: hashToken("tv") } });
  const connect = async () => {
    const leave = new AbortController();
    const request = new Request("https://x/", { signal: leave.signal, headers: { Authorization: "Bearer tv" } });
    const reader = (await streamToScreen(request, { db, listen: listenToAccount })).body!.pipeThrough(new TextDecoderStream()).getReader();
    return { leave, next: async () => (await reader.read()).value };
  };
  const before = await connect();
  expect(await before.next()).toContain('"accountName":"busan"');
  await openLink(await askLink(busan), db);
  expect(await before.next()).toBeUndefined(); // The end, with no "revoked".
  const after = await connect();
  expect(await after.next()).toContain('"accountName":"seoul"');
  after.leave.abort();
});

test("a new time zone at the same moment also counts for the new store", async () => {
  await addOrder(busan.id, 500, "2027-01-19T20:00:00Z");
  const token = await askLink(busan);
  await Promise.all([openLink(token, db), db.$transaction((tx) => changeTimeZone(tx, seoul.accountId, "Europe/Paris", false))]);
  const days = await db.dailyTotal.findMany({ where: { storeId: busan.id } });
  expect(days.map(({ day }) => day.toISOString().slice(0, 10))).toEqual(["2027-01-19"]);
});

test("saves the name and the colour of a store of this account only", async () => {
  expect(await saveStore(seoul.accountId, { id: seoul.id, name: " Shop ", colour: "#AA00FF" }, db)).toBe(true);
  expect(await saveStore(seoul.accountId, { id: busan.id, name: "Mine", colour: "#aa00ff" }, db)).toBe(true);
  expect(await readStores(seoul.accountId, db)).toMatchObject([{ name: "Shop", colour: "#aa00ff" }]);
  expect(await readStores(busan.accountId, db)).toMatchObject([{ name: "busan", colour: "#ffc83d" }]);
  for (const wrong of [{ name: "" }, { name: "x".repeat(61) }, { colour: "red" }, { colour: "#fff;x" }, { colour: null }]) {
    expect(await saveStore(seoul.accountId, { id: seoul.id, name: "Shop", colour: "#aa00ff", ...wrong }, db)).toBe(false);
  }
});

test("the list never holds a token", async () => {
  await db.credential.create({ data: { storeId: seoul.id, encryptedToken: "v1.secret" } });
  expect(JSON.stringify(await readStores(seoul.accountId, db))).not.toContain("secret");
});
