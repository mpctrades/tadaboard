// The TV screen. Today it plays fake sales in a loop.
// Pairing and the live stream arrive in sprint 1 (C1-1).
import { fakeMessages, type ScreenMessage, type Settings, type Totals } from "@tadaboard/shared";
import { formatMoney } from "./money.ts";
import { createSeen } from "./seen.ts";
import { playChime } from "./sound.ts";

const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element;
};
const saleCard = find("sale");
const countryNames = new Intl.DisplayNames("en", { type: "region" });
const isNewSale = createSeen();
let currency = "";

function showSettings(settings: Settings) {
  currency = settings.currency;
  find("store").textContent = settings.accountName;
}

function showTotals({ today, orders }: Totals) {
  find("total").textContent = formatMoney({ minor: today, currency });
  find("orders").textContent = `${orders} ${orders === 1 ? "order" : "orders"}`;
}

/** Shows a message, and returns how long the demo waits before the next one. */
function show(message: ScreenMessage): number {
  switch (message.type) {
    case "snapshot":
      showSettings(message.settings);
      showTotals(message.totals);
      return 4000;
    case "sale": {
      if (!isNewSale(message.id)) return 0;
      const products = message.items.map(({ title, qty }) => `${qty} × ${title}`).join(", ");
      const country = message.country && countryNames.of(message.country);
      find("sale-total").textContent = `+ ${formatMoney(message.display)}`;
      find("sale-products").textContent = [country, products].filter(Boolean).join(" · ");
      saleCard.classList.add("show");
      playChime();
      showTotals(message.totals);
      return 5000;
    }
    case "totals":
      showTotals(message.totals);
      return 4000;
    case "settings":
      showSettings(message.settings);
      return 1000;
    case "revoked": // The new pairing code arrives with C1-1.
    case "ping":
      return 0;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

for (let round = 1; ; round++) {
  for (const message of fakeMessages) {
    // New ids at each round, or the screen would ignore the sales as duplicates.
    const delay = show(message.type === "sale" ? { ...message, id: `${message.id}_${round}` } : message);
    if (delay === 0) continue;
    await wait(delay);
    saleCard.classList.remove("show");
    await wait(1000);
  }
}
