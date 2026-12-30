import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { trackOnline } from "./screens.server.ts";
import { readSummary } from "./shopify-summary.server.ts";
import { hashToken } from "./tv-stream.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());
beforeEach(async () => {
  await db.account.deleteMany();
  vi.stubEnv("SHOPIFY_CLIENT_ID", "client1");
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", "test-secret");
});
afterEach(() => vi.unstubAllEnvs());

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
function ask(shop: string, secret = "test-secret") {
  const now = Date.now() / 1000;
  const site = `https://${shop}.myshopify.com`;
  const text = `${encode({ alg: "HS256" })}.${encode({ iss: `${site}/admin`, dest: site, aud: "client1", nbf: now - 5, exp: now + 55 })}`;
  const token = `${text}.${createHmac("sha256", secret).update(text).digest("base64url")}`;
  return readSummary(new Request("https://x/", { method: "POST", headers: { Authorization: `Bearer ${token}` } }), db);
}
const addAccount = async (name: string) => {
  const store = { platform: "SHOPIFY", domain: `${name}.myshopify.com`, name, colour: "#ffc83d" } as const;
  return (await db.account.create({ data: { name, timeZone: "Asia/Seoul", currency: "KRW", stores: { create: store } } })).id;
};
const addScreen = async (accountId: string, name: string) =>
  (await db.screen.create({ data: { accountId, name, themeId: "aurora", tokenHash: hashToken(name) } })).id;

test("shows the plan, the owner and the TVs of this account only", async () => {
  const [seoul, busan] = [await addAccount("seoul"), await addAccount("busan")];
  await db.account.update({ where: { id: busan }, data: { plan: "PRO" } });
  await db.user.create({ data: { email: "owner@example.com", role: "OWNER", accountId: busan } });
  await addScreen(seoul, "Office");
  const tv = trackOnline(await addScreen(seoul, "Shop"));
  tv.seen();
  await vi.waitFor(async () => expect(await (await ask("seoul")).json()).toEqual({ plan: "SOLO", hasOwner: false, screens: 2, online: 1 }));
  expect(await (await ask("busan")).json()).toEqual({ plan: "PRO", hasOwner: true, screens: 0, online: 0 });
  tv.gone();
});

test("refuses a request that Shopify did not sign, and an unknown store", async () => {
  await addAccount("seoul");
  expect((await ask("seoul", "wrong")).status).toBe(401);
  expect((await ask("unknown")).status).toBe(401);
});
