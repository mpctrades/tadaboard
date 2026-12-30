import { createHmac } from "node:crypto";
import type { SalesJob } from "@tadaboard/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { jobOptions } from "./sales-queue.server.ts";
import { receiveFromShopify } from "./shopify-webhook.server.ts";

const secret = "test-secret";
const shopper = { first_name: "Jane", email: "jane@example.com", phone: "+33100000000", address1: "1 Test Street" };
const order = JSON.stringify({
  admin_graphql_api_id: "gid://shopify/Order/820982911946154508",
  created_at: "2027-01-05T09:00:00+09:00",
  source_name: "web",
  test: false,
  total_price_set: { presentment_money: { amount: "124.00", currency_code: "EUR" }, shop_money: { amount: "210000", currency_code: "KRW" } },
  customer: shopper,
  shipping_address: { ...shopper, country_code: "FR" },
});
const refund = (amount: string) => `{"admin_graphql_api_id":"gid://shopify/Refund/7","order_id":820982911946154508,
  "created_at":"2027-01-05T09:00:00Z","note":"Jane called",
  "transactions":[{"kind":"refund","status":"success","amount":"${amount}","currency":"EUR"}]}`;

let queued: SalesJob[];
let logs: string;
const add = async (job: SalesJob) => void queued.push(job);
const send = (body: string, type: SalesJob["type"], headers: Record<string, string> = {}, to = add) =>
  receiveFromShopify(
    new Request("http://localhost/", {
      method: "POST",
      body,
      headers: {
        "X-Shopify-Hmac-Sha256": createHmac("sha256", secret).update(body).digest("base64"),
        "X-Shopify-Shop-Domain": "demo.myshopify.com",
        ...headers,
      },
    }),
    type,
    to,
  );

beforeEach(() => {
  queued = [];
  logs = "";
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", secret);
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...parts) => void (logs += parts.join(" ")));
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("queues a signed order and a signed refund, without customer details", async () => {
  expect((await send(order, "order")).status).toBe(200);
  expect((await send(refund("20.50"), "refund")).status).toBe(200);
  expect(queued).toMatchObject([
    { type: "order", storeDomain: "demo.myshopify.com", order: { amount: { minor: 12400, currency: "EUR" }, country: "FR" } },
    { type: "refund", refund: { orderExternalId: "gid://shopify/Order/820982911946154508", amount: { minor: 2050 } } },
  ]);
  expect(JSON.stringify(queued) + logs).not.toMatch(/Jane|jane@|\+331|Test Street/);
});

test("a false signature never enters the queue", async () => {
  expect((await send(order, "order", { "X-Shopify-Hmac-Sha256": "false" })).status).toBe(401);
  expect((await send(refund("1.00"), "refund", { "X-Shopify-Hmac-Sha256": "" })).status).toBe(401);
  expect(queued).toEqual([]);
});

test("refuses what it cannot read, and never logs the content", async () => {
  expect((await send("Jane, not JSON", "order")).status).toBe(422);
  expect((await send(order, "refund")).status).toBe(422);
  expect((await send(order, "order", { "X-Shopify-Shop-Domain": "evil.example.com" })).status).toBe(422);
  expect(queued).toEqual([]);
  expect(logs).not.toContain("Jane");
});

test("a refund without money is accepted, but not queued", async () => {
  expect((await send(refund("0.00"), "refund")).status).toBe(200);
  expect(queued).toEqual([]);
});

test("asks Shopify to send again when the queue is down", async () => {
  const down = async () => Promise.reject(new Error("Redis does not answer"));
  expect((await send(order, "order", {}, down)).status).toBe(503);
});

test("the same order always gets the same job id", async () => {
  await send(order, "order");
  await send(order, "order");
  expect(queued.map((job) => jobOptions(job).jobId)).toEqual(Array(2).fill("shopify-order-820982911946154508"));
});

test("stops when the secret is missing", async () => {
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", "");
  expect((await send(order, "order")).status).toBe(500);
  expect(queued).toEqual([]);
});

test("queues a cancelled order, with its own job id", async () => {
  const cancelled = JSON.stringify({ ...JSON.parse(order), cancelled_at: "2027-01-05T09:30:00Z" });
  expect((await send(cancelled, "cancel")).status).toBe(200);
  expect((await send(order, "cancel")).status).toBe(422); // Not cancelled.
  expect(queued).toEqual([
    { platform: "shopify", storeDomain: "demo.myshopify.com", type: "cancel", cancel: { externalId: "gid://shopify/Order/820982911946154508", cancelledAt: "2027-01-05T09:30:00.000Z" } },
  ]);
  expect(jobOptions(queued[0]!).jobId).toBe("shopify-cancel-820982911946154508");
});
