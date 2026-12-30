import { createHmac } from "node:crypto";
import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { acceptCode, pairingStatus, startPairing } from "./pairing.server.ts";
import { streamToScreen } from "./tv-stream.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

const addStore = (name: string) =>
  db.account.create({
    data: {
      name, timeZone: "Asia/Seoul", currency: "KRW",
      stores: { create: { platform: "SHOPIFY", domain: `${name}.myshopify.com`, name, colour: "#ffc83d" } },
    },
  });
let seoul: { id: string };
beforeEach(async () => {
  await db.account.deleteMany();
  await db.pairingCode.deleteMany();
  seoul = await addStore("seoul");
  vi.stubEnv("SHOPIFY_CLIENT_ID", "client-1");
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", "test-secret");
});
afterEach(() => vi.unstubAllEnvs());

const post = (body: object, headers = {}) => {
  const text = JSON.stringify(body);
  return new Request("https://x/", { method: "POST", body: text, headers: { "Content-Length": `${text.length}`, ...headers } });
};
function idToken(shop: string, key = "test-secret") {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const site = `https://${shop}.myshopify.com`;
  const seconds = Date.now() / 1000;
  const text = `${encode({ alg: "HS256" })}.${encode({ iss: `${site}/admin`, dest: site, aud: "client-1", nbf: seconds - 5, exp: seconds + 55 })}`;
  return `${text}.${createHmac("sha256", key).update(text).digest("base64url")}`;
}
const start = async (): Promise<{ code: string; secret: string }> => (await startPairing(db)).json();
const accept = async (code: string, shop = "seoul", key?: string) =>
  (await acceptCode(post({ code }, { Authorization: `Bearer ${idToken(shop, key)}` }), db)).status;
const status = async (secret: string) => {
  const response = await pairingStatus(post({ secret }), db);
  return response.ok ? response.json() : response.status;
};
const canStream = async (token: string) => {
  const leave = new AbortController();
  const request = new Request("https://x/", { signal: leave.signal, headers: { Authorization: `Bearer ${token}` } });
  const { status } = await streamToScreen(request, { db, listen: async () => () => {} });
  leave.abort();
  return status === 200;
};

test("the TV shows a code, the merchant types it, the TV gets a token that works", async () => {
  const { code, secret } = await start();
  expect(code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
  expect(await status(secret)).toEqual({ status: "waiting" });
  expect(await accept(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)}`)).toBe(204);
  const accepted = await status(secret);
  expect(accepted).toEqual({ status: "accepted", token: expect.any(String) });
  expect(await canStream(accepted.token)).toBe(true);
  // The answer was lost: the TV asks again.
  expect(await status(secret)).toEqual(accepted);
  expect(await db.screen.findMany()).toMatchObject([{ accountId: seoul.id, name: "TV 1", themeId: "aurora" }]);
});

test("the database holds no code secret and no token", async () => {
  const { code, secret } = await start();
  await accept(code);
  const { token } = await status(secret);
  const stored = JSON.stringify([await db.pairingCode.findMany(), await db.screen.findMany()]);
  expect(stored).not.toContain(secret);
  expect(stored).not.toContain(token);
});

test("a code is over after 10 minutes", async () => {
  const { code, secret } = await start();
  await db.pairingCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
  expect(await accept(code)).toBe(404);
  expect(await status(secret)).toBe(404);
  await start();
  expect(await db.pairingCode.count()).toBe(1);
});

test("a double click adds one screen, and another account cannot take the TV", async () => {
  await addStore("busan");
  const { code } = await start();
  expect(await Promise.all([accept(code), accept(code), accept(code)])).toEqual([204, 204, 204]);
  expect(await accept(code, "busan")).toBe(404);
  expect(await db.screen.count()).toBe(1);
});

test("only a merchant signed in at Shopify can add a TV", async () => {
  const { code } = await start();
  expect(await accept(code, "seoul", "wrong")).toBe(401);
  expect(await accept(code, "unknown")).toBe(401);
  expect(await db.screen.count()).toBe(0);
});

test("after 10 wrong codes, even the right one is blocked for this shop only", async () => {
  await addStore("busan");
  const { code } = await start();
  const answers = await Promise.all(Array.from({ length: 14 }, () => accept("WRONG2")));
  expect(answers.filter((answer) => answer === 404)).toHaveLength(10);
  expect(answers.filter((answer) => answer === 429)).toHaveLength(4);
  expect(await accept(code)).toBe(429);
  expect(await accept(code, "busan")).toBe(204);
});

test("right codes are never blocked", async () => {
  for (let i = 0; i < 12; i++) expect(await accept((await start()).code)).toBe(204);
});

test("refuses a body it cannot read", async () => {
  expect((await pairingStatus(post({ secret: 5 }), db)).status).toBe(400);
  expect((await pairingStatus(post({ secret: "x".repeat(2000) }), db)).status).toBe(400);
});
