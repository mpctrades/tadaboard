import { expect, test } from "vitest";
import { createSeen, isOld } from "./seen.ts";

test("accepts an id once, and forgets only the oldest", () => {
  const isNew = createSeen(2);
  expect(["a", "a", "b", "c", "c", "b", "a"].map(isNew)).toEqual([true, false, true, true, false, false, true]);
});

test("a sale is old after 60 seconds", () => {
  const now = Date.parse("2027-01-20T03:01:00Z");
  expect(["2027-01-20T03:00:59Z", "2027-01-20T03:00:00Z", "2027-01-20T02:59:59Z"].map((at) => isOld(at, now))).toEqual([false, false, true]);
});
