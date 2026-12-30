import { countDay, type Db } from "@tadaboard/db";
import type { IncomingOrder, IncomingRefund, Money, SaleMessage, SalesJob } from "@tadaboard/shared";

// The sales engine: stores each order and refund once, then counts the day again
// from what is stored. Counting again, instead of adding, keeps the total right
// when a message comes twice or late.

export type Outcome = {
  result: "saved" | "duplicate";
  accountId: string;
  /** Only for a new order that counts: the screens then ring. */
  sale: Omit<SaleMessage, "v" | "type" | "totals"> | null;
};
type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];
type Shop = { id: string; timeZone: string; currency: string };

/** Handles one order or refund from the queue. When it throws, the queue tries again later. */
export function handleSale(db: Db, job: SalesJob, countTestOrders: boolean): Promise<Outcome> {
  return db.$transaction(async (tx) => {
    // Locks the store until the end: two sales at the same moment are counted one after the other.
    const [store] = await tx.$queryRaw<{ id: string; accountId: string }[]>`
      SELECT "id", "accountId" FROM "store"
      WHERE "platform" = 'SHOPIFY' AND "domain" = ${job.storeDomain}
      FOR UPDATE`;
    if (!store) throw new Error(`Unknown store: ${job.storeDomain}`);
    const { accountId } = store;
    // Read after the lock: the time zone may have changed while we waited.
    const { timeZone, currency } = await tx.account.findUniqueOrThrow({ where: { id: accountId } });
    const shop: Shop = { id: store.id, timeZone, currency };

    let sale: Outcome["sale"] = null;
    if (job.type === "order") {
      const orderId = await saveOrder(tx, shop, job.order);
      if (!orderId) return { result: "duplicate", accountId, sale };
      sale = toSale(orderId, shop, job.order, countTestOrders);
    } else if (!(await saveRefund(tx, shop, job.refund))) {
      return { result: "duplicate", accountId, sale };
    }
    await countDay(tx, shop, job.type === "order" ? job.order.createdAt : job.refund.createdAt, countTestOrders);
    return { result: "saved", accountId, sale };
  });
}

/** The amount in the account currency, or nothing when we have no exchange rate. */
function toDisplay(order: IncomingOrder, currency: string): Money | undefined {
  return [order.amount, order.shopAmount].find((money) => money.currency === currency);
}

/** What the screens show, or null when the order does not count. Same rules as countDay. */
function toSale(orderId: string, shop: Shop, order: IncomingOrder, countTestOrders: boolean): Outcome["sale"] {
  const display = toDisplay(order, shop.currency);
  if (!display || order.amount.minor === 0 || (order.test && !countTestOrders)) return null;
  const { amount, country, channel, test, createdAt } = order;
  return {
    id: `evt_${orderId}`,
    storeId: shop.id,
    amount,
    display,
    country,
    channel,
    items: order.items.map((item) => ({ ...item, image: null })), // The pictures need the products of the shop: later.
    test,
    occurredAt: createdAt,
  };
}

/** Returns the id of the new order, or nothing when we already have it. */
async function saveOrder(tx: Transaction, shop: Shop, order: IncomingOrder): Promise<string | undefined> {
  const display = toDisplay(order, shop.currency);
  const [saved] = await tx.order.createManyAndReturn({
    select: { id: true },
    data: {
      storeId: shop.id,
      externalId: order.externalId,
      amount: order.amount.minor,
      currency: order.amount.currency,
      displayAmount: display?.minor ?? null,
      displayCurrency: shop.currency,
      country: order.country,
      channel: order.channel === "pos" ? "POS" : "ONLINE",
      isTest: order.test,
      createdAt: order.createdAt,
    },
    skipDuplicates: true,
  });
  return saved?.id;
}

async function saveRefund(tx: Transaction, shop: Shop, refund: IncomingRefund): Promise<boolean> {
  const order = await tx.order.findUnique({
    where: { storeId_externalId: { storeId: shop.id, externalId: refund.orderExternalId } },
    include: { refunds: true },
  });
  // The refund can arrive before its order: the queue tries again.
  if (!order) throw new Error("The order of this refund is not here yet");
  if (order.refunds.some(({ externalId }) => externalId === refund.externalId)) return false;
  if (order.currency !== refund.amount.currency) throw new Error("The refund and its order have different currencies");

  // Uses the rate of the order. Converts the sum of its refunds, not each one, so
  // that a full refund in several parts gives back exactly the amount of the order.
  const { amount: paid, displayAmount: shown } = order;
  const convert = (amount: bigint) =>
    shown === null ? null : paid === 0n ? 0n : (amount * shown * 2n + paid) / (paid * 2n);
  const before = order.refunds.reduce((sum, { amount }) => sum + amount, 0n);
  const amount = BigInt(refund.amount.minor);
  const total = convert(before + amount);
  await tx.refund.create({
    data: {
      orderId: order.id,
      externalId: refund.externalId,
      amount,
      displayAmount: total === null ? null : total - (convert(before) ?? 0n),
      createdAt: refund.createdAt,
    },
  });
  return true;
}
