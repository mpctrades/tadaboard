import type { SaleMessage, TotalsMessage } from "./messages.ts";

// From the worker to the website, through Redis: one channel for each account.

/** "refresh": the user changed something. Each screen then gets a new snapshot. */
export type LiveMessage = SaleMessage | TotalsMessage | { v: 1; type: "refresh" };

export const accountChannel = (accountId: string) => `account:${accountId}`;
