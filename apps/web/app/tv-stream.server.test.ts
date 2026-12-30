import { randomUUID } from "node:crypto";
import { type Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { accountChannel, type ScreenMessage } from "@tadaboard/shared";
import { Redis } from "ioredis";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { openLive, type Listen } from "./live.server.ts";
import { hashToken, streamToScreen } from "./tv-stream.server.ts";

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) throw new Error("Missing setting: REDIS_URL. See .env.example");

let db: Db;
let remove: (() => Promise<void>) | undefined;
const redis = new Redis(redisUrl);
const connectionName = `test-${randomUUID()}`;
const live = openLive(`${redisUrl}?connectionName=${connectionName}`);
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(async () => {
  live.close();
  redis.disconnect();
  await remove?.();
});

const noon = new Date("2027-01-20T03:00:00Z"); // 12:00 in Seoul
const addAccount = async (name: string, token: string) => {
  const account = await db.account.create({
    data: {
      name, timeZone: "Asia/Seoul", currency: "KRW",
      stores: { create: { platform: "SHOPIFY", domain: `${name}.myshopify.com`, name, colour: "#ffc83d" } },
      screens: { create: { name: "TV", themeId: "classic", tokenHash: hashToken(token) } },
    },
    include: { stores: true },
  });
  return { id: account.id, storeId: account.stores[0]!.id };
};
const setTotal = (storeId: string, amount: number, orders: number, day = new Date("2027-01-20")) =>
  db.dailyTotal.upsert({
    where: { storeId_day: { storeId, day } },
    create: { storeId, day, amount, orders, currency: "KRW" },
    update: { amount, orders },
  });

let seoul: { id: string; storeId: string };
let leave: AbortController;
beforeEach(async () => {
  await db.account.deleteMany();
  seoul = await addAccount("seoul", "seoul-token");
  leave = new AbortController();
});
afterEach(() => leave.abort());

const connect = (token: string | null, options: Parameters<typeof streamToScreen>[1] = {}) =>
  streamToScreen(
    new Request("http://tv.test/api/tv/stream", { signal: leave.signal, headers: token ? { Authorization: `Bearer ${token}` } : {} }),
    { db, listen: live.listen, now: () => noon, ...options },
  );
/** Reads one message at a time. Returns null at the end of the stream. */
function read(response: Response) {
  expect(response.status).toBe(200);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  return async (): Promise<ScreenMessage | null> => {
    const { done, value } = await reader.read();
    if (done) return null;
    expect(value).toMatch(/^data: .*\n\n$/);
    return JSON.parse(value.slice(6));
  };
}
const totals = (today: number, orders: number) => ({ today, orders, average: orders ? today / orders : 0, goalPct: null });
const publish = (accountId: string, today: number) =>
  redis.publish(accountChannel(accountId), JSON.stringify({ v: 1, type: "totals", totals: totals(today, 1) }));

test("no token or a wrong token: refused", async () => {
  expect((await connect(null)).status).toBe(401);
  expect((await connect("wrong")).status).toBe(401);
});

test("first the current totals, then the messages in order", async () => {
  await setTotal(seoul.storeId, 45_000, 1);
  const response = await connect("seoul-token");
  expect(response.headers.get("Content-Type")).toBe("text/event-stream");
  for (const today of [1, 2, 3]) await publish(seoul.id, today);
  const next = read(response);
  expect(await next()).toEqual({
    v: 1, type: "snapshot", totals: totals(45_000, 1),
    settings: { accountName: "seoul", currency: "KRW", themeId: "classic", soundOn: true },
  });
  for (const today of [1, 2, 3]) expect(await next()).toMatchObject({ type: "totals", totals: { today } });
});

test("a TV never receives the sales of another account", async () => {
  const other = await addAccount("busan", "busan-token");
  await setTotal(other.storeId, 99_000, 1);
  const next = read(await connect("seoul-token"));
  expect(await next()).toMatchObject({ type: "snapshot", totals: totals(0, 0) });
  expect(await publish(other.id, 99_000)).toBe(0);
  await publish(seoul.id, 7);
  expect(await next()).toMatchObject({ totals: { today: 7 } });
});

test("a sale during the connection is not lost", async () => {
  // The sale arrives after we listen, and before the snapshot is read.
  const listen: Listen = async (accountId, listener) => {
    const stop = await live.listen(accountId, listener);
    await setTotal(seoul.storeId, 45_000, 1);
    return stop;
  };
  expect(await read(await connect("seoul-token", { listen }))()).toMatchObject({ type: "snapshot", totals: totals(45_000, 1) });
});

test("after Redis was away, the TV gets the totals again", async () => {
  const next = read(await connect("seoul-token"));
  expect(await next()).toMatchObject({ totals: { today: 0 } });
  await setTotal(seoul.storeId, 45_000, 1);
  const clients = String(await redis.client("LIST")).split("\n");
  const id = clients.find((line) => line.includes(`name=${connectionName} `))!.match(/^id=(\d+)/)![1]!;
  await redis.client("KILL", "ID", id);
  expect(await next()).toMatchObject({ type: "snapshot", totals: totals(45_000, 1) });
  await publish(seoul.id, 8);
  expect(await next()).toMatchObject({ type: "totals", totals: { today: 8 } });
});

test("a ping, and the total starts again at midnight", async () => {
  await setTotal(seoul.storeId, 45_000, 1);
  let now = noon;
  const next = read(await connect("seoul-token", { pingEvery: 50, now: () => now }));
  expect(await next()).toMatchObject({ type: "snapshot" });
  expect(await next()).toEqual({ v: 1, type: "ping" });
  now = new Date("2027-01-20T15:00:00Z"); // 00:00 in Seoul
  let message = await next();
  while (message?.type === "ping") message = await next();
  expect(message).toEqual({ v: 1, type: "totals", totals: totals(0, 0) });
});

test.each([
  ["removed", () => db.screen.deleteMany()],
  ["paired again", () => db.screen.updateMany({ data: { tokenHash: hashToken("new-token") } })],
])("a screen that was %s is told, then disconnected", async (_, change) => {
  const next = read(await connect("seoul-token", { pingEvery: 50 }));
  await next();
  await change();
  let message = await next();
  while (message?.type === "ping") message = await next();
  expect(message).toEqual({ v: 1, type: "revoked" });
  expect(await next()).toBeNull();
});

test("when the TV leaves, we stop listening", async () => {
  await read(await connect("seoul-token"))();
  expect(await publish(seoul.id, 1)).toBe(1);
  leave.abort();
  await vi.waitFor(async () => expect(await publish(seoul.id, 1)).toBe(0));
});

test("a TV that does not read is disconnected", async () => {
  const response = await connect("seoul-token");
  for (let i = 0; i < 300; i++) await publish(seoul.id, i);
  await vi.waitFor(async () => expect(await publish(seoul.id, 1)).toBe(0));
  await response.body!.cancel();
});

test("Redis does not answer: the TV is asked to try later", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await connect("seoul-token", { listen: () => new Promise(() => {}), answerWithin: 50 })).status).toBe(503);
  error.mockRestore();
});
