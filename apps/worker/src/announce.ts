import { readTotals, type Db } from "@tadaboard/db";
import { accountChannel, type LiveMessage } from "@tadaboard/shared";
import type { Outcome } from "./sales.ts";

/**
 * Tells the screens of the account. Only a new order that counts makes them ring.
 * All the rest updates the numbers quietly. That includes a duplicate: the first
 * try may have stopped after it saved the order and before it told the screens.
 */
export async function announce(
  db: Db,
  publish: (channel: string, message: string) => Promise<unknown>,
  { accountId, sale }: Outcome,
): Promise<void> {
  const { totals } = await readTotals(db, accountId);
  const message: LiveMessage = sale ? { v: 1, type: "sale", ...sale, totals } : { v: 1, type: "totals", totals };
  await publish(accountChannel(accountId), JSON.stringify(message));
}
