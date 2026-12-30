// PROPOSAL (A0-4): the messages the server sends to the TV screen.
// To check against page 5 of the plan before anyone depends on it.
// Rule: no customer name, e-mail, phone or street in any message.

/** Whole number in the smallest unit: 1250 EUR = 12.50 euros, 1250 JPY = 1250 yen. */
export type Money = { amount: number; currency: string };

/** The numbers for one day, in the time zone and currency of the account. */
export type Totals = {
  /** The day, as YYYY-MM-DD. */
  day: string;
  /** Sales of the day minus refunds made that day. Can be below zero. */
  net: Money;
  /** How many orders count for the day. */
  orders: number;
};

/** What the account chose for its screen. */
export type Settings = {
  storeName: string;
  /** For example "Asia/Seoul". */
  timeZone: string;
  themeId: string;
  soundOn: boolean;
};

/** One new sale: starts the sound and the show. */
export type Sale = {
  /** Unique, so the screen never shows the same sale twice. */
  id: string;
  /** When the order was created, ISO 8601 in UTC. */
  createdAt: string;
  total: Money;
  products: { title: string; quantity: number }[];
};

export type ScreenMessage =
  /** Everything the screen needs. Sent first, and after each reconnection. */
  | { type: "snapshot"; settings: Settings; totals: Totals }
  /** One sale. The new totals arrive in their own message. */
  | { type: "sale"; sale: Sale }
  /** Replaces the old totals: after a sale, a refund or a new day. */
  | { type: "totals"; totals: Totals }
  /** Replaces the old settings. */
  | { type: "settings"; settings: Settings };
