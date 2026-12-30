import { expect, test } from "vitest";
import { fakeMessages } from "./fake.ts";
import type { SaleMessage } from "./messages.ts";

// Copied from page 5. The type check fails if the contract moves away from it.
const page5 = {
  v: 1,
  type: "sale",
  id: "evt_01J...",
  storeId: "sto_123",
  amount: { minor: 12400, currency: "EUR" },
  display: { minor: 12400, currency: "EUR" },
  country: "FR",
  channel: "online",
  items: [{ title: "Snail Essence", qty: 2, image: "https://..." }],
  test: false,
  occurredAt: "2027-01-20T08:15:02Z",
  totals: { today: 428600, orders: 63, average: 6803, goalPct: 71 },
} satisfies SaleMessage;

const sales = fakeMessages.filter((m) => m.type === "sale");

test("the fake sales have the same fields as the example of page 5", () => {
  expect(sales.length).toBeGreaterThan(0);
  for (const sale of sales) expect(Object.keys(sale)).toEqual(Object.keys(page5));
});

test("the fake totals follow the fake sales, and a duplicate changes nothing", () => {
  const [first] = fakeMessages;
  if (first?.type !== "snapshot") throw new Error("The first message must be a snapshot");
  let { today, orders } = first.totals;
  const seen = new Set<string>();
  for (const { id, display, totals } of sales) {
    if (!seen.has(id)) {
      today += display.minor;
      orders += 1;
    }
    seen.add(id);
    expect(totals).toMatchObject({ today, orders, average: Math.round(today / orders) });
  }
  expect(seen.size).toBeLessThan(sales.length);
});
