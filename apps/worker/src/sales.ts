import type { Db } from "@tadaboard/db";
import type { IncomingOrder, IncomingRefund, Money, SalesJob } from "@tadaboard/shared";

// The sales engine: stores each order and refund once, then counts the day again
// from what is stored. Counting again, instead of adding, keeps the total right
// when a message comes twice or late.

export type SaleResult = "saved" | "duplicate";
type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];
type Shop = { id: string; timeZone: string; currency: string };

/** Handles one order or refund from the queue. When it throws, the queue tries again later. */
export function handleSale(db: Db, job: SalesJob, countTestOrders: boolean): Promise<SaleResult> {
  return db.$transaction(async (tx) => {
    // Locks the store until the end: two sales at the same moment are counted one after the other.
    const [shop] = await tx.$queryRaw<Shop[]>`
      SELECT s."id", a."timeZone", a."currency"
      FROM "store" s JOIN "account" a ON a."id" = s."accountId"
      WHERE s."platform" = 'SHOPIFY' AND s."domain" = ${job.storeDomain}
      FOR UPDATE OF s`;
    if (!shop) throw new Error(`Unknown store: ${job.storeDomain}`);

    const isNew = job.type === "order" ? await saveOrder(tx, shop, job.order) : await saveRefund(tx, shop, job.refund);
    if (!isNew) return "duplicate";
    await countDay(tx, shop, job.type === "order" ? job.order.createdAt : job.refund.createdAt, countTestOrders);
    return "saved";
  });
}

/** The amount in the account currency, or nothing when we have no exchange rate. */
function toDisplay(order: IncomingOrder, currency: string): Money | undefined {
  return [order.amount, order.shopAmount].find((money) => money.currency === currency);
}

async function saveOrder(tx: Transaction, shop: Shop, order: IncomingOrder): Promise<boolean> {
  const display = toDisplay(order, shop.currency);
  const { count } = await tx.order.createMany({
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
  return count === 1;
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

/** Counts the sales and refunds of one day, in the time zone of the account. */
async function countDay(tx: Transaction, shop: Shop, moment: string, countTestOrders: boolean): Promise<void> {
  await tx.$executeRaw`
    WITH "day" AS (
      SELECT (${moment}::timestamptz AT TIME ZONE ${shop.timeZone})::date AS "date"
    ), "limits" AS (
      SELECT "date",
        "date"::timestamp AT TIME ZONE ${shop.timeZone} AS "start",
        ("date" + 1)::timestamp AT TIME ZONE ${shop.timeZone} AS "end"
      FROM "day"
    ), "counted" AS (
      SELECT * FROM "order"
      WHERE "storeId" = ${shop.id}::uuid AND "amount" > 0 AND "cancelledAt" IS NULL
        AND "displayAmount" IS NOT NULL AND "displayCurrency" = ${shop.currency}
        AND (NOT "isTest" OR ${countTestOrders}::boolean)
    ), "sales" AS (
      SELECT COALESCE(SUM("displayAmount"), 0) AS "amount", COUNT(*) AS "orders"
      FROM "counted", "limits" WHERE "createdAt" >= "start" AND "createdAt" < "end"
    ), "refunds" AS (
      SELECT COALESCE(SUM(r."displayAmount"), 0) AS "amount"
      FROM "refund" r JOIN "counted" o ON o."id" = r."orderId", "limits"
      WHERE r."createdAt" >= "start" AND r."createdAt" < "end"
    )
    INSERT INTO "daily_total" ("storeId", "day", "amount", "currency", "orders")
    SELECT ${shop.id}::uuid, "limits"."date", "sales"."amount" - "refunds"."amount", ${shop.currency}, "sales"."orders"
    FROM "limits", "sales", "refunds"
    ON CONFLICT ("storeId", "day") DO UPDATE
    SET "amount" = EXCLUDED."amount", "currency" = EXCLUDED."currency", "orders" = EXCLUDED."orders"`;
}
