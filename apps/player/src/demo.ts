import { fakeMessages } from "@tadaboard/shared";
import { show, showNote } from "./screen.ts";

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
      await new Promise((resolve) => setTimeout(resolve, 6000));
    }
  }
}
