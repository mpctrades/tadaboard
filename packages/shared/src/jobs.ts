import type { Money } from "./messages.ts";

// What the website puts in the queue for the worker. It stays in Redis for
// some days, so the rule applies here too: no name, e-mail, phone or street.

export const SALES_QUEUE = "sales";
/** The safety check of all the stores. Its jobs have no data. */
export const CHECKS_QUEUE = "checks";

export type OrderItem = { title: string; qty: number };

export type IncomingOrder = {
  externalId: string;
  /** Paid by the customer. */
  amount: Money;
  /** The same amount in the currency of the shop, converted by the platform. */
  shopAmount: Money;
  /** Two letters, for example "FR". */
  country: string | null;
  channel: "online" | "pos";
  test: boolean;
  /** Shown on the screen, not stored. */
  items: OrderItem[];
  /** ISO 8601 in UTC. */
  createdAt: string;
};

export type IncomingRefund = {
  externalId: string;
  orderExternalId: string;
  /** Given back to the customer, in the currency the customer paid. */
  amount: Money;
  /** ISO 8601 in UTC. */
  createdAt: string;
};

/** A cancelled order does not count any more, and its refunds neither. */
export type IncomingCancel = {
  externalId: string;
  /** ISO 8601 in UTC. */
  cancelledAt: string;
};

export type SalesJob = {
  platform: "shopify";
  /** For example "demo.myshopify.com". */
  storeDomain: string;
} & ({ type: "order"; order: IncomingOrder } | { type: "refund"; refund: IncomingRefund } | { type: "cancel"; cancel: IncomingCancel });
