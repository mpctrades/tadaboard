import type { ScreenMessage, Settings } from "./messages.ts";

const day = "2027-01-04";
const settings: Settings = {
  storeName: "Demo Store",
  timeZone: "Asia/Seoul",
  themeId: "demo",
  soundOn: true,
};

/** A short fake day, in order: start, two sales, a refund, a settings change. */
export const fakeMessages: ScreenMessage[] = [
  { type: "snapshot", settings, totals: { day, net: { amount: 120_000, currency: "KRW" }, orders: 3 } },
  {
    type: "sale",
    sale: {
      id: "fake-1",
      createdAt: "2027-01-04T01:15:00Z",
      total: { amount: 45_000, currency: "KRW" },
      products: [{ title: "Blue mug", quantity: 2 }],
    },
  },
  { type: "totals", totals: { day, net: { amount: 165_000, currency: "KRW" }, orders: 4 } },
  {
    type: "sale",
    sale: {
      id: "fake-2",
      createdAt: "2027-01-04T01:20:00Z",
      total: { amount: 89_000, currency: "KRW" },
      products: [
        { title: "Canvas bag", quantity: 1 },
        { title: "Notebook", quantity: 3 },
      ],
    },
  },
  { type: "totals", totals: { day, net: { amount: 254_000, currency: "KRW" }, orders: 5 } },
  // A refund of 45,000 won: the total goes down, the order count stays.
  { type: "totals", totals: { day, net: { amount: 209_000, currency: "KRW" }, orders: 5 } },
  { type: "settings", settings: { ...settings, soundOn: false } },
];
