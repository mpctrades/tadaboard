import type { SaleMessage, ScreenMessage, Settings } from "./messages.ts";

const settings: Settings = { accountName: "Demo Store", currency: "KRW", themeId: "aurora", soundOn: true };

const firstSale: SaleMessage = {
  v: 1,
  type: "sale",
  id: "evt_fake_1",
  storeId: "sto_fake_1",
  amount: { minor: 45_000, currency: "KRW" },
  display: { minor: 45_000, currency: "KRW" },
  country: "KR",
  channel: "online",
  items: [{ title: "Blue mug", qty: 2, image: null }],
  test: false,
  occurredAt: "2027-01-04T01:15:00Z",
  totals: { today: 165_000, orders: 4, average: 41_250, goalPct: 33 },
};

/** A short fake day for an account in KRW with a goal of 500,000 won. */
export const fakeMessages: ScreenMessage[] = [
  { v: 1, type: "snapshot", settings, totals: { today: 120_000, orders: 3, average: 40_000, goalPct: 24 } },
  firstSale,
  // The same sale again: the screen must ignore it.
  firstSale,
  { v: 1, type: "ping" },
  {
    // Paid in euros, shown in won.
    v: 1,
    type: "sale",
    id: "evt_fake_2",
    storeId: "sto_fake_2",
    amount: { minor: 6_200, currency: "EUR" },
    display: { minor: 105_400, currency: "KRW" },
    country: "FR",
    channel: "online",
    items: [
      { title: "Canvas bag", qty: 1, image: null },
      { title: "Notebook", qty: 3, image: null },
    ],
    test: false,
    occurredAt: "2027-01-04T01:20:00Z",
    totals: { today: 270_400, orders: 5, average: 54_080, goalPct: 54 },
  },
  // A refund of 45,000 won: the total goes down, with no sound.
  { v: 1, type: "totals", totals: { today: 225_400, orders: 5, average: 45_080, goalPct: 45 } },
  { v: 1, type: "settings", settings: { ...settings, soundOn: false } },
];
