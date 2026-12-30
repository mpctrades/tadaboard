import { fakeMessages, type SaleMessage } from "@tadaboard/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createSaleQueue } from "./sale-queue.ts";

const example = fakeMessages.find((message) => message.type === "sale")!;
const sale = (id: number): SaleMessage => ({ ...example, id: `${id}` });

let log: string[];
let queue: ReturnType<typeof createSaleQueue>;
beforeEach(() => {
  vi.useFakeTimers();
  log = [];
  queue = createSaleQueue({
    onShow: (sales) => log.push(sales.map(({ id }) => id).join(" ")),
    onHide: () => log.push("hide"),
  });
});
afterEach(() => vi.useRealTimers());

test("a sale shows at once, for 5 seconds", () => {
  queue.add(sale(1));
  expect(log).toEqual(["1"]);
  vi.advanceTimersByTime(4999);
  expect(log).toEqual(["1"]);
  vi.advanceTimersByTime(1);
  expect(log).toEqual(["1", "hide"]);
});

test("10 sales in 5 seconds give one big sale after the first one", () => {
  for (let id = 1; id <= 10; id++) {
    queue.add(sale(id));
    if (id < 10) vi.advanceTimersByTime(5000 / 9);
  }
  vi.advanceTimersByTime(60_000);
  expect(log).toEqual(["1", "hide", "2 3 4 5 6 7 8 9 10", "hide"]);
});

test("a sale during the pause waits, and a later one shows at once", () => {
  queue.add(sale(1));
  vi.advanceTimersByTime(5200);
  queue.add(sale(2));
  expect(log).toEqual(["1", "hide"]);
  vi.advanceTimersByTime(300);
  expect(log).toEqual(["1", "hide", "2"]);
  vi.advanceTimersByTime(60_000);
  queue.add(sale(3));
  expect(log).toEqual(["1", "hide", "2", "hide", "3"]);
});

test("a removed screen forgets the sales that wait, and works again", () => {
  queue.add(sale(1));
  queue.add(sale(2));
  queue.clear();
  vi.advanceTimersByTime(60_000);
  expect(log).toEqual(["1", "hide"]);
  queue.add(sale(3));
  expect(log).toEqual(["1", "hide", "3"]);
});
