import { createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { isFromShopify, parseShopifyJson, readShopifyCancel, readShopifyOrder, readShopifyRefund, toMinor } from "./shopify.ts";

test("accepts only the signature made with our secret", () => {
  const body = Buffer.from('{"price":"₩1"}');
  const sign = (secret: string) => createHmac("sha256", secret).update(body).digest("base64");
  expect(isFromShopify(body, sign("right"), "right")).toBe(true);
  expect(isFromShopify(body, sign("wrong"), "right")).toBe(false);
  expect(isFromShopify(Buffer.from('{"price":"₩2"}'), sign("right"), "right")).toBe(false);
  expect(isFromShopify(body, "short", "right")).toBe(false);
  expect(isFromShopify(body, null, "right")).toBe(false);
  expect(() => isFromShopify(body, sign(""), "")).toThrow("secret");
});

test("turns a price into the smallest unit, with no x100 error", () => {
  expect(toMinor("124.00", "EUR")).toBe(12400);
  expect(toMinor("0.29", "USD")).toBe(29);
  expect(toMinor("19.9", "USD")).toBe(1990);
  expect(toMinor("12400", "KRW")).toBe(12400);
  expect(toMinor("12400.00", "KRW")).toBe(12400);
  for (const [price, currency] of [["12.345", "EUR"], ["1.50", "KRW"], ["1,5", "EUR"], ["", "EUR"]] as const) {
    expect(() => toMinor(price, currency)).toThrow();
  }
});

const order = {
  admin_graphql_api_id: "gid://shopify/Order/820982911946154508",
  created_at: "2027-01-04T10:15:00+09:00",
  test: true,
  source_name: "web",
  total_price_set: {
    presentment_money: { amount: "62.00", currency_code: "EUR" },
    shop_money: { amount: "105400", currency_code: "KRW" },
  },
  shipping_address: { country_code: "FR" },
  line_items: [{ title: "Blue mug", quantity: 2 }],
};

test("reads what the customer paid, and the date in UTC", () => {
  expect(readShopifyOrder(order)).toEqual({
    externalId: "gid://shopify/Order/820982911946154508",
    amount: { minor: 6200, currency: "EUR" },
    shopAmount: { minor: 105400, currency: "KRW" },
    country: "FR",
    channel: "online",
    test: true,
    items: [{ title: "Blue mug", qty: 2 }],
    createdAt: "2027-01-04T01:15:00.000Z",
  });
});

test("a sale in the shop has no shipping address", () => {
  const sale = readShopifyOrder({ ...order, source_name: "pos", shipping_address: null });
  expect(sale).toMatchObject({ channel: "pos", country: null });
});

test("an order without a readable list of products is still a sale", () => {
  expect(readShopifyOrder({ ...order, line_items: undefined }).items).toEqual([]);
  expect(readShopifyOrder({ ...order, line_items: [null, { title: "No quantity" }] }).items).toEqual([]);
});

test("refuses an order it cannot read, and names only the field", () => {
  expect(() => readShopifyOrder({ ...order, total_price_set: null })).toThrow("total_price_set");
  expect(() => readShopifyOrder({ ...order, created_at: "soon" })).toThrow("created_at");
  expect(() => readShopifyOrder([])).toThrow();
});

const transaction = { kind: "refund", status: "success", amount: "20.50", currency: "EUR" };
const refundJson = (transactions: unknown[]) =>
  `{"admin_graphql_api_id":"gid://shopify/Refund/890088186047892319","order_id":820982911946154508,
    "created_at":"2027-01-05T09:00:00+09:00","transactions":${JSON.stringify(transactions)}}`;
const readRefund = (...transactions: unknown[]) => readShopifyRefund(parseShopifyJson(refundJson(transactions)));

test("reads a refund, and keeps every digit of the order id", () => {
  expect(readRefund(transaction, { ...transaction, status: "pending", amount: "1.00" })).toEqual({
    externalId: "gid://shopify/Refund/890088186047892319",
    orderExternalId: "gid://shopify/Order/820982911946154508",
    amount: { minor: 2150, currency: "EUR" },
    createdAt: "2027-01-05T00:00:00.000Z",
  });
});

test("a refund that gives no money back is not a refund for us", () => {
  expect(readRefund()).toBeNull();
  expect(readRefund({ ...transaction, status: "failure" }, { ...transaction, kind: "sale" })).toBeNull();
  expect(readRefund({ ...transaction, amount: "0.00" })).toBeNull();
});

test("never guesses the currency of a refund", () => {
  expect(() => readRefund({ ...transaction, currency: null })).toThrow("currency");
  expect(() => readRefund(transaction, { ...transaction, currency: "USD" })).toThrow("currency");
});

test("reads a cancelled order", () => {
  const cancelled = { admin_graphql_api_id: "gid://shopify/Order/7", cancelled_at: "2027-01-05T09:00:00+09:00" };
  expect(readShopifyCancel(cancelled)).toEqual({ externalId: "gid://shopify/Order/7", cancelledAt: "2027-01-05T00:00:00.000Z" });
  expect(() => readShopifyCancel({ ...cancelled, cancelled_at: null })).toThrow("cancelled_at");
});
