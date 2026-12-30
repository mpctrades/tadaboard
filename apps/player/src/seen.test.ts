import { expect, test } from "vitest";
import { createSeen } from "./seen.ts";

test("accepts an id once, and forgets only the oldest", () => {
  const isNew = createSeen(2);
  expect(["a", "a", "b", "c", "c", "b", "a"].map(isNew)).toEqual([true, false, true, true, false, false, true]);
});
