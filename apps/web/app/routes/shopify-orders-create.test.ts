import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { action } from "./shopify-orders-create.ts";

// Invented customer: none of it may reach the log.
const customer = ["Jane", "Example", "jane@example.com", "+33100000000", "1 Test Street", "75001"];
const [first_name, last_name, email, phone, address1, zip] = customer;
const order = JSON.stringify({
  admin_graphql_api_id: "gid://shopify/Order/1",
  created_at: "2027-01-04T10:15:00+09:00",
  test: true,
  source_name: "web",
  total_price_set: { presentment_money: { amount: "62.00", currency_code: "EUR" } },
  email,
  phone,
  customer: { first_name, last_name, email },
  shipping_address: { first_name, last_name, address1, zip, phone, country_code: "FR" },
});

const send = (body: string, secret = "test-secret") =>
  action({
    request: new Request("http://localhost/webhooks/shopify/orders-create", {
      method: "POST",
      headers: { "X-Shopify-Hmac-Sha256": createHmac("sha256", secret).update(body).digest("base64") },
      body,
    }),
  });

let logged: string[];
beforeEach(() => {
  logged = [];
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", "test-secret");
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...parts) => void logged.push(parts.join(" ")));
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("logs a real order, with nothing about the customer", async () => {
  expect((await send(order)).status).toBe(200);
  expect(logged).toHaveLength(1);
  expect(logged[0]).toContain('"amount":{"minor":6200,"currency":"EUR"},"country":"FR"');
  for (const detail of customer) expect(logged[0]).not.toContain(detail);
});

test("refuses a false signature, and logs nothing about the order", async () => {
  expect((await send(order, "wrong")).status).toBe(401);
  expect(logged.join()).not.toContain("gid://");
});

test("an order it cannot read is not lost, and its content is not logged", async () => {
  expect((await send(`${email} {`)).status).toBe(422);
  expect((await send(JSON.stringify({ email }))).status).toBe(422);
  expect(logged.join()).not.toContain(email);
});

test("stops when the secret is missing", async () => {
  vi.stubEnv("SHOPIFY_CLIENT_SECRET", "");
  expect((await send(order)).status).toBe(500);
});
