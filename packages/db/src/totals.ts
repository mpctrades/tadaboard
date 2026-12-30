import type { Totals } from "@tadaboard/shared";
import type { Db } from "./index.ts";

/** Today's numbers of all the stores of an account, and which day it is there. */
export async function readTotals(db: Db, accountId: string, now = new Date()): Promise<{ day: string; totals: Totals }> {
  const [row] = await db.$queryRaw<{ day: string; today: bigint; orders: number }[]>`
    WITH "account_day" AS (
      SELECT "id", "currency", (${now.toISOString()}::timestamptz AT TIME ZONE "timeZone")::date AS "day"
      FROM "account" WHERE "id" = ${accountId}::uuid
    )
    SELECT a."day"::text AS "day",
      COALESCE(SUM(t."amount"), 0)::bigint AS "today",
      COALESCE(SUM(t."orders"), 0)::int AS "orders"
    FROM "account_day" a
    LEFT JOIN "store" s ON s."accountId" = a."id"
    LEFT JOIN "daily_total" t ON t."storeId" = s."id" AND t."day" = a."day" AND t."currency" = a."currency"
    GROUP BY a."day"`;
  if (!row) throw new Error("Unknown account");
  const today = Number(row.today);
  return {
    day: row.day,
    // The goal arrives with B2-3.
    totals: { today, orders: row.orders, average: row.orders ? Math.round(today / row.orders) : 0, goalPct: null },
  };
}
