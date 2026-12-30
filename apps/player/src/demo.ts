import { fakeMessages } from "@tadaboard/shared";
import { show, showNote } from "./screen.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 10 sales in 5 seconds: the first one, then one big sale. */
async function playManySales(round: number) {
  const start = fakeMessages.find((message) => message.type === "snapshot")!;
  const sale = fakeMessages.find((message) => message.type === "sale")!;
  const { minor } = sale.display;
  show(start, Date.now());
  for (let i = 1; i <= 10; i++) {
    const orders = start.totals.orders + i;
    const today = start.totals.today + i * minor;
    const totals = { ...start.totals, today, orders, average: Math.round(today / orders) };
    const now = Date.now();
    show({ ...sale, id: `many_${round}_${i}`, country: i % 3 ? "KR" : "FR", occurredAt: new Date(now).toISOString(), totals }, now);
    await wait(500);
  }
  await wait(8000);
}

/** Plays fake sales in a loop, with no server: open the player with ?demo */
export async function playDemo(): Promise<never> {
  showNote("Demo: fake sales");
  for (let round = 1; ; round++) {
    for (const message of fakeMessages) {
      if (message.type === "ping") continue;
      const now = Date.now();
      // New ids at each round, or the screen would ignore the sales as duplicates.
      const fresh = { id: `${"id" in message ? message.id : ""}_${round}`, occurredAt: new Date(now).toISOString() };
      show(message.type === "sale" ? { ...message, ...fresh } : message, now);
      await wait(6000);
    }
    await playManySales(round);
  }
}
