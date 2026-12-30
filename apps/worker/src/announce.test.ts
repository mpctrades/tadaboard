import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import type { IncomingOrder, IncomingRefund, SalesJob } from "@tadaboard/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { announce } from "./announce.ts";
import { handleSale } from "./sales.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

let accountId: string;
beforeEach(async () => {
  await db.account.deleteMany();
  const store = { platform: "SHOPIFY", domain: "seoul.myshopify.com", name: "Seoul", colour: "#ffc83d" } as const;
  const account = await db.account.create({ data: { name: "Seoul", timeZone: "Asia/Seoul", currency: "KRW", stores: { create: store } } });
  accountId = account.id;
});

const won = (minor: number) => ({ minor, currency: "KRW" });
/** Handles the job like the worker does, and returns what the screens receive. */
async function play(job: { type: "order"; order: IncomingOrder } | { type: "refund"; refund: IncomingRefund }) {
  const sent: { channel: string; message: { type: string; totals: unknown } & Record<string, unknown> }[] = [];
  const salesJob: SalesJob = { platform: "shopify", storeDomain: "seoul.myshopify.com", ...job };
  const outcome = await handleSale(db, salesJob, false);
  await announce(db, async (channel, message) => sent.push({ channel, message: JSON.parse(message) }), outcome);
  expect(sent).toHaveLength(1);
  return sent[0]!;
}
const order = (id: number, change: Partial<IncomingOrder> = {}) =>
  play({
    type: "order",
    order: {
      externalId: `order-${id}`, amount: won(10_000), shopAmount: won(10_000), country: "KR", channel: "online",
      test: false, items: [{ title: "Blue mug", qty: 2 }], createdAt: new Date().toISOString(), ...change,
    },
  });

test("a new order rings, with its products and the new totals", async () => {
  await order(1);
  const { channel, message } = await order(2, { amount: won(5_000), shopAmount: won(5_000) });
  expect(channel).toBe(`account:${accountId}`);
  expect(message).toMatchObject({
    v: 1, type: "sale", amount: won(5_000), display: won(5_000), country: "KR",
    items: [{ title: "Blue mug", qty: 2, image: null }],
    totals: { today: 15_000, orders: 2, average: 7_500, goalPct: null },
  });
});

test("a duplicate, a test order and an order at 0 do not ring", async () => {
  await order(1);
  const totals = { today: 10_000, orders: 1, average: 10_000, goalPct: null };
  const quiet = { v: 1, type: "totals", totals };
  expect((await order(1)).message).toEqual(quiet);
  expect((await order(2, { test: true })).message).toEqual(quiet);
  expect((await order(3, { amount: won(0), shopAmount: won(0) })).message).toEqual(quiet);
});

test("a refund updates the total with no sound", async () => {
  await order(1);
  const refund = { externalId: "refund-1", orderExternalId: "order-1", amount: won(4_000), createdAt: new Date().toISOString() };
  expect((await play({ type: "refund", refund })).message).toMatchObject({ type: "totals", totals: { today: 6_000, orders: 1 } });
});
