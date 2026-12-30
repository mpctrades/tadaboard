import { changeTimeZone, type Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import type { IncomingOrder, IncomingRefund } from "@tadaboard/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { handleSale } from "./sales.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

const SEOUL = "seoul.myshopify.com";
const addStore = (domain: string, timeZone: string, currency: string) =>
  db.account.create({
    data: { name: domain, timeZone, currency, stores: { create: { platform: "SHOPIFY", domain, name: domain, colour: "#ffc83d" } } },
  });

beforeEach(async () => {
  await db.account.deleteMany();
  await addStore(SEOUL, "Asia/Seoul", "KRW");
});

const won = (minor: number) => ({ minor, currency: "KRW" });
const noon = "2027-01-20T03:00:00.000Z"; // 12:00 in Seoul
const order = (id: number, change: Partial<IncomingOrder> = {}, storeDomain = SEOUL, countTests = false) => {
  const amount = change.amount ?? won(10_000);
  const base = { externalId: `gid://shopify/Order/${id}`, amount, shopAmount: amount, country: "KR", channel: "online", test: false, items: [], createdAt: noon } satisfies IncomingOrder;
  return handleSale(db, { platform: "shopify", storeDomain, type: "order", order: { ...base, ...change } }, countTests);
};
const refund = (id: number, orderId: number, change: Partial<IncomingRefund> = {}) => {
  const base = { externalId: `gid://shopify/Refund/${id}`, orderExternalId: `gid://shopify/Order/${orderId}`, amount: won(4_000), createdAt: noon };
  return handleSale(db, { platform: "shopify", storeDomain: SEOUL, type: "refund", refund: { ...base, ...change } }, false);
};
/** For example ["2027-01-20 10000 KRW, 1"]: day, amount, number of orders. */
const totals = async (domain = SEOUL) =>
  (await db.dailyTotal.findMany({ where: { store: { domain } }, orderBy: { day: "asc" } })).map(
    (t) => `${t.day.toISOString().slice(0, 10)} ${t.amount} ${t.currency}, ${t.orders}`,
  );

test("the same order sent 3 times counts once", async () => {
  expect((await Promise.all([order(1), order(1), order(1)])).map(({ result }) => result).sort()).toEqual(["duplicate", "duplicate", "saved"]);
  expect(await totals()).toEqual(["2027-01-20 10000 KRW, 1"]);
});

test("many orders at the same moment are all counted", async () => {
  await Promise.all(Array.from({ length: 40 }, (_, i) => order(i + 1)));
  expect(await totals()).toEqual(["2027-01-20 400000 KRW, 40"]);
});

test("test orders and orders at 0 are stored, but do not count", async () => {
  await order(1, { test: true });
  await order(2, { amount: won(0) });
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 0"]);
  expect(await db.order.count()).toBe(2);
});

test("the staging switch counts test orders", async () => {
  await order(1, { test: true }, SEOUL, true);
  expect(await totals()).toEqual(["2027-01-20 10000 KRW, 1"]);
});

const cancel = (orderId: number) =>
  handleSale(db, { platform: "shopify", storeDomain: SEOUL, type: "cancel", cancel: { externalId: `gid://shopify/Order/${orderId}`, cancelledAt: noon } }, false);

test("a cancelled order leaves the total, once, with no sound", async () => {
  await order(1);
  await order(2);
  expect(await cancel(1)).toMatchObject({ result: "saved", sale: null });
  expect((await cancel(1)).result).toBe("duplicate");
  expect(await totals()).toEqual(["2027-01-20 10000 KRW, 1"]);
});

test("a cancelled order leaves its day, and its refund leaves another day", async () => {
  await order(1);
  await refund(1, 1, { createdAt: "2027-01-22T03:00:00.000Z" });
  expect(await totals()).toEqual(["2027-01-20 10000 KRW, 1", "2027-01-22 -4000 KRW, 0"]);
  await cancel(1);
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 0", "2027-01-22 0 KRW, 0"]);
  await refund(2, 1); // Shopify can send the refund after the cancellation.
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 0", "2027-01-22 0 KRW, 0"]);
});

test("a cancellation that arrives before its order is tried again", async () => {
  await expect(cancel(1)).rejects.toThrow("not here yet");
});

test("23:59 and 00:01 in the time zone of the account are two days", async () => {
  await order(1, { createdAt: "2027-01-20T14:59:59.999Z" });
  await order(2, { createdAt: "2027-01-20T15:00:00.000Z" });
  expect(await totals()).toEqual(["2027-01-20 10000 KRW, 1", "2027-01-21 10000 KRW, 1"]);
});

test("a day of 25 hours is one day", async () => {
  await addStore("ny.myshopify.com", "America/New_York", "USD");
  const amount = { minor: 1050, currency: "USD" };
  await order(1, { amount, createdAt: "2027-11-07T04:00:00Z" }, "ny.myshopify.com"); // 00:00
  await order(2, { amount, createdAt: "2027-11-08T04:59:59Z" }, "ny.myshopify.com"); // 23:59:59
  await order(3, { amount, createdAt: "2027-11-08T05:00:00Z" }, "ny.myshopify.com"); // 00:00 the next day
  expect(await totals("ny.myshopify.com")).toEqual(["2027-11-07 2100 USD, 2", "2027-11-08 1050 USD, 1"]);
  expect(await totals()).toEqual([]);
});

test("a refund lowers the day of the refund, once, and the order still counts", async () => {
  await order(1);
  await refund(1, 1);
  expect((await refund(1, 1)).result).toBe("duplicate");
  await refund(2, 1, { createdAt: "2027-01-21T03:00:00Z" });
  expect(await totals()).toEqual(["2027-01-20 6000 KRW, 1", "2027-01-21 -4000 KRW, 0"]);
});

test("the refund of a test order does not count", async () => {
  await order(1, { test: true });
  await refund(1, 1);
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 0"]);
});

test("a refund that arrives before its order is tried again", async () => {
  await expect(refund(1, 1)).rejects.toThrow("not here yet");
  await order(1);
  expect((await refund(1, 1)).result).toBe("saved");
});

test("another currency uses the amount of the shop, and 3 part refunds give back all of it", async () => {
  const eur = (minor: number) => ({ minor, currency: "EUR" });
  await order(1, { amount: eur(1000), shopAmount: won(17_001) });
  expect(await totals()).toEqual(["2027-01-20 17001 KRW, 1"]);
  await refund(1, 1, { amount: eur(333) });
  await refund(2, 1, { amount: eur(333) });
  await refund(3, 1, { amount: eur(334) });
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 1"]);
  await expect(refund(4, 1, { amount: won(1) })).rejects.toThrow("different currencies");
});

test("an order without an exchange rate is stored, but does not count", async () => {
  await order(1, { amount: { minor: 1000, currency: "EUR" } });
  await refund(1, 1, { amount: { minor: 500, currency: "EUR" } });
  expect(await totals()).toEqual(["2027-01-20 0 KRW, 0"]);
  expect(await db.refund.count()).toBe(1);
});

test("an unknown store is refused", async () => {
  await expect(order(1, {}, "other.myshopify.com")).rejects.toThrow("Unknown store");
});

test("sales during a change of time zone end in the right day", async () => {
  const early = "2027-01-19T20:00:00.000Z"; // The 20th in Seoul, the 19th in Paris.
  const { id } = await db.account.findFirstOrThrow();
  await order(1, { createdAt: early });
  const change = db.$transaction((tx) => changeTimeZone(tx, id, "Europe/Paris", false));
  await Promise.all([change, ...Array.from({ length: 20 }, (_, i) => order(i + 2, { createdAt: early }))]);
  expect(await totals()).toEqual(["2027-01-19 210000 KRW, 21"]);
});

test("a sale that waits for the change uses the new time zone", async () => {
  const { id } = await db.account.findFirstOrThrow();
  let sale: Promise<unknown> | undefined;
  await db.$transaction(async (tx) => {
    await changeTimeZone(tx, id, "Europe/Paris", false);
    sale = order(1, { createdAt: "2027-01-19T20:00:00.000Z" });
    await new Promise((resolve) => setTimeout(resolve, 200)); // The sale now waits for our lock.
  });
  await sale;
  expect(await totals()).toEqual(["2027-01-19 10000 KRW, 1"]);
});
