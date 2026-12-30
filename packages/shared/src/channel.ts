import type { SaleMessage, TotalsMessage } from "./messages.ts";

// From the worker to the website, through Redis: one channel for each account.

export type LiveMessage = SaleMessage | TotalsMessage;

export const accountChannel = (accountId: string) => `account:${accountId}`;
