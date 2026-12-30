import { createHmac, timingSafeEqual } from "node:crypto";
import type { Money } from "@tadaboard/shared";

/** The only parts of an order we read. Never add the name, e-mail, phone or street. */
export type ShopifyOrder = {
  externalId: string;
  /** Paid by the customer. */
  amount: Money;
  country: string | null;
  channel: "online" | "pos";
  test: boolean;
  /** ISO 8601 in UTC. */
  createdAt: string;
};

/** Checks the X-Shopify-Hmac-Sha256 header. Needs the body exactly as received. */
export function isFromShopify(rawBody: Uint8Array, signature: string | null, secret: string): boolean {
  if (!secret) throw new Error("The Shopify secret is empty");
  if (!signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("base64"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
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

function text(value: unknown, name: string): string {
  if (typeof value !== "string" || value === "") throw new Error(`Order field not valid: ${name}`);
  return value;
}

/** Reads an orders/create message. Errors name the field, never its content. */
export function readShopifyOrder(payload: unknown): ShopifyOrder {
  const paid = field(field(payload, "total_price_set"), "presentment_money");
  const currency = text(field(paid, "currency_code"), "total_price_set currency");
  const createdAt = new Date(text(field(payload, "created_at"), "created_at"));
  if (Number.isNaN(createdAt.getTime())) throw new Error("Order field not valid: created_at");
  const country = field(field(payload, "shipping_address"), "country_code");
  return {
    // Not "id": that number is too long for JavaScript, which would change its last digits.
    externalId: text(field(payload, "admin_graphql_api_id"), "admin_graphql_api_id"),
    amount: { minor: toMinor(text(field(paid, "amount"), "total_price_set amount"), currency), currency },
    country: typeof country === "string" && /^[A-Z]{2}$/.test(country) ? country : null,
    channel: field(payload, "source_name") === "pos" ? "pos" : "online",
    test: field(payload, "test") === true,
    createdAt: createdAt.toISOString(),
  };
}
