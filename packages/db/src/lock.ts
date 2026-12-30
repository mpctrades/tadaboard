import type { Db } from "./index.ts";

type Transaction = Parameters<Parameters<Db["$transaction"]>[0]>[0];

/** One at a time for each shop, until the end of the transaction: two new tokens at once would cancel each other. */
export async function lockShop(tx: Transaction, domain: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`shopify:${domain}`}, 0))`;
}
