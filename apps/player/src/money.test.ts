import { expect, test } from "vitest";
import { formatMoney } from "./money.ts";

test("uses cents only for currencies that have them", () => {
  expect(formatMoney({ amount: 1250, currency: "EUR" })).toBe("€12.50");
  expect(formatMoney({ amount: 1250, currency: "KRW" })).toBe("₩1,250");
  expect(formatMoney({ amount: 1250, currency: "JPY" })).toBe("¥1,250");
  expect(formatMoney({ amount: -500, currency: "USD" })).toBe("-$5.00");
});
