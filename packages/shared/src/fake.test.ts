import { expect, test } from "vitest";
import { fakeMessages } from "./fake.ts";

test("the fake day starts with a snapshot and its totals follow the sales", () => {
  const [first, ...rest] = fakeMessages;
  if (first?.type !== "snapshot") throw new Error("The first message must be a snapshot");

  let { net, orders } = first.totals;
  let sold: number | undefined;
  for (const message of rest) {
    if (message.type === "sale") {
      sold = message.sale.total.amount;
    } else if (message.type === "totals") {
      if (sold !== undefined) {
        expect(message.totals.net.amount).toBe(net.amount + sold);
        expect(message.totals.orders).toBe(orders + 1);
      } else {
        // No sale just before: this is the refund.
        expect(message.totals.net.amount).toBeLessThan(net.amount);
        expect(message.totals.orders).toBe(orders);
      }
      ({ net, orders } = message.totals);
      sold = undefined;
    }
  }
  expect(new Set(fakeMessages.map((m) => m.type))).toEqual(new Set(["snapshot", "sale", "totals", "settings"]));
});
