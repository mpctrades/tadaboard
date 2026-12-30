import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingCancel, IncomingOrder, IncomingRefund, Money, OrderItem } from "@tadaboard/shared";

// Reads what Shopify sends. Never read the name, e-mail, phone or street of a shopper.

/** Checks the X-Shopify-Hmac-Sha256 header. Needs the body exactly as received. */
export function isFromShopify(rawBody: Uint8Array, signature: string | null, secret: string): boolean {
  if (!secret) throw new Error("The Shopify secret is empty");
  if (!signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("base64"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * JSON.parse, but "order_id" stays a text with all its digits. The number can be
 * too long for JavaScript, which would change the last ones.
 */
export function parseShopifyJson(body: string): unknown {
  type Reviver = (key: string, value: unknown, context: { source?: string }) => unknown;
  const keepOrderId: Reviver = (key, value, { source }) =>
    key === "order_id" && typeof value === "number" ? source : value;
  return JSON.parse(body, keepOrderId as (key: string, value: unknown) => unknown);
}

/** "124.00" EUR gives 12400, "12400" KRW gives 12400. Works on the text, never on a decimal number. */
export function toMinor(price: string, currency: string): number {
  const decimals =
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const [, whole, fraction = ""] = /^(\d+)(?:\.(\d+))?$/.exec(price) ?? [];
  const minor = Number(`${whole}${fraction.slice(0, decimals).padEnd(decimals, "0")}`);
  if (/[^0]/.test(fraction.slice(decimals)) || !Number.isSafeInteger(minor)) {
    throw new Error(`Price not valid for ${currency}`);
  }
  return minor;
}

const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : undefined;

// Errors name the field, never its content.
const invalid = (name: string) => new Error(`Shopify field not valid: ${name}`);

function text(value: unknown, name: string): string {
  if (typeof value !== "string" || value === "") throw invalid(name);
  return value;
}

function id(payload: unknown, kind: "Order" | "Refund"): string {
  // Not "id": that number can be too long for JavaScript.
  const value = text(field(payload, "admin_graphql_api_id"), "admin_graphql_api_id");
  if (!new RegExp(`^gid://shopify/${kind}/\\d+$`).test(value)) throw invalid("admin_graphql_api_id");
  return value;
}

function time(payload: unknown, name: "created_at" | "cancelled_at"): string {
  const date = new Date(text(field(payload, name), name));
  if (Number.isNaN(date.getTime())) throw invalid(name);
  return date.toISOString();
}

function totalPrice(payload: unknown, side: "presentment_money" | "shop_money"): Money {
  const money = field(field(payload, "total_price_set"), side);
  const currency = text(field(money, "currency_code"), `total_price_set ${side} currency`);
  return { minor: toMinor(text(field(money, "amount"), `total_price_set ${side} amount`), currency), currency };
}

/** The products, for the screen. An order without a readable list is still a sale. */
function readItems(lines: unknown): OrderItem[] {
  if (!Array.isArray(lines)) return [];
  return lines.slice(0, 20).flatMap((line) => {
    const [title, qty] = [field(line, "title"), field(line, "quantity")];
    return typeof title === "string" && typeof qty === "number" ? [{ title: title.slice(0, 200), qty }] : [];
  });
}

/** Reads an orders/create message. */
export function readShopifyOrder(payload: unknown): IncomingOrder {
  const country = field(field(payload, "shipping_address"), "country_code");
  return {
    externalId: id(payload, "Order"),
    amount: totalPrice(payload, "presentment_money"),
    shopAmount: totalPrice(payload, "shop_money"),
    country: typeof country === "string" && /^[A-Z]{2}$/.test(country) ? country : null,
    channel: field(payload, "source_name") === "pos" ? "pos" : "online",
    test: field(payload, "test") === true,
    items: readItems(field(payload, "line_items")),
    createdAt: time(payload, "created_at"),
  };
}

/** Reads an orders/cancelled message. */
export const readShopifyCancel = (payload: unknown): IncomingCancel => ({
  externalId: id(payload, "Order"),
  cancelledAt: time(payload, "cancelled_at"),
});

/** Reads a refunds/create message. Null when no money goes back, for example a restock only. */
export function readShopifyRefund(payload: unknown): IncomingRefund | null {
  const externalId = id(payload, "Refund");
  const transactions = field(payload, "transactions");
  if (!Array.isArray(transactions)) throw invalid("transactions");
  // "pending" counts: the shop has decided to give the money back.
  const paidBack = transactions.filter(
    (t) => field(t, "kind") === "refund" && ["success", "pending"].includes(String(field(t, "status"))),
  );
  if (paidBack.length === 0) return null;

  const currency = text(field(paidBack[0], "currency"), "transactions currency");
  let minor = 0;
  for (const transaction of paidBack) {
    if (field(transaction, "currency") !== currency) throw invalid("transactions currency");
    minor += toMinor(text(field(transaction, "amount"), "transactions amount"), currency);
  }
  if (minor === 0) return null;
  const orderId = text(field(payload, "order_id"), "order_id");
  if (!/^\d+$/.test(orderId)) throw invalid("order_id");
  return {
    externalId,
    orderExternalId: `gid://shopify/Order/${orderId}`,
    amount: { minor, currency },
    createdAt: time(payload, "created_at"),
  };
}
