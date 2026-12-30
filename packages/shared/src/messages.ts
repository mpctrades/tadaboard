// The contract between the server and the screens: page 5 of the war plan.
// A change here needs the agreement of A, B and C.
// Rule: no customer name, e-mail, phone or street in any message.

/** Whole number in the smallest unit: 12400 EUR = 124.00 euros, 12400 KRW = 12,400 won. */
export type Money = { minor: number; currency: string };

/** Today's numbers. Amounts are in the smallest unit of the account currency. */
export type Totals = {
  today: number;
  orders: number;
  average: number;
  /** PROPOSAL: null when the account has no goal. */
  goalPct: number | null;
};

/** PROPOSAL: page 5 does not say what the settings contain. */
export type Settings = {
  accountName: string;
  /** The account currency, for every amount in Totals. */
  currency: string;
  themeId: string;
  soundOn: boolean;
};

/** On connection and reconnection. Show everything, with no sound. */
export type SnapshotMessage = { v: 1; type: "snapshot"; settings: Settings; totals: Totals };

/** New order: sound, animation, new totals. No sound if older than 60 seconds. */
export type SaleMessage = {
  v: 1;
  type: "sale";
  /** Unique, used to ignore duplicates. */
  id: string;
  storeId: string;
  /** Paid by the customer. */
  amount: Money;
  /** The same amount in the account currency. */
  display: Money;
  /** Two letters, for example "FR". */
  country: string | null;
  channel: "online" | "pos";
  /** PROPOSAL: image is null when the product has none. */
  items: { title: string; qty: number; image: string | null }[];
  test: boolean;
  /** ISO 8601 in UTC. */
  occurredAt: string;
  totals: Totals;
};

/** Refund, cancel or correction. Update the numbers quietly. */
export type TotalsMessage = { v: 1; type: "totals"; totals: Totals };

/** The user changed something. Apply it with no reload. */
export type SettingsMessage = { v: 1; type: "settings"; settings: Settings };

/** The screen was removed. Delete its token and show a new code. */
export type RevokedMessage = { v: 1; type: "revoked" };

/** Every 25 seconds. If nothing arrives for 60 seconds, reconnect. */
export type PingMessage = { v: 1; type: "ping" };

export type ScreenMessage =
  | SnapshotMessage
  | SaleMessage
  | TotalsMessage
  | SettingsMessage
  | RevokedMessage
  | PingMessage;
