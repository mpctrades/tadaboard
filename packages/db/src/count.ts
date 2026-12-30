import type { Db } from "./index.ts";

type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];
type Shop = { id: string; timeZone: string; currency: string };

/** Counts the sales and refunds of one day, in the time zone of the account. */
export async function countDay(tx: Transaction, shop: Shop, moment: string, countTestOrders: boolean): Promise<void> {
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

/**
 * Changes the time zone of an account, and counts all its days again. Locks its
 * stores first, like the sales engine: a sale at the same moment waits, then uses
 * the new time zone.
 */
export async function changeTimeZone(tx: Transaction, accountId: string, timeZone: string, countTestOrders: boolean): Promise<void> {
  const stores = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "store" WHERE "accountId" = ${accountId}::uuid ORDER BY "id" FOR UPDATE`;
  const { currency } = await tx.account.update({ where: { id: accountId }, data: { timeZone } });
  await tx.dailyTotal.deleteMany({ where: { store: { accountId } } });
  for (const { id } of stores) {
    // One moment in each day that has an order or a refund.
    const days = await tx.$queryRaw<{ moment: Date }[]>`
      SELECT MIN("createdAt") AS "moment" FROM (
        SELECT "createdAt" FROM "order" WHERE "storeId" = ${id}::uuid
        UNION ALL
        SELECT r."createdAt" FROM "refund" r JOIN "order" o ON o."id" = r."orderId" WHERE o."storeId" = ${id}::uuid
      ) "moments"
      GROUP BY ("createdAt" AT TIME ZONE ${timeZone})::date`;
    for (const { moment } of days) await countDay(tx, { id, timeZone, currency }, moment.toISOString(), countTestOrders);
  }
}
