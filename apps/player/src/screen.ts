import type { SaleMessage, ScreenMessage, Settings, Totals } from "@tadaboard/shared";
import { formatMoney } from "./money.ts";
import { createSaleQueue } from "./sale-queue.ts";
import { createSeen, isOld } from "./seen.ts";
import { playChime } from "./sound.ts";

// What the TV draws. The themes replace this with C1-2.

const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element;
};
const saleCard = find("sale");
const countryNames = new Intl.DisplayNames("en", { type: "region" });
const isNewSale = createSeen();
let currency = "";
let soundOn = true;
const sales = createSaleQueue({ onShow: showSales, onHide: () => saleCard.classList.remove("show") });

export function showCode(code: string) {
  // Two groups of 3 are easier to read from far away.
  find("code").textContent = `${code.slice(0, 3)} ${code.slice(3)}`;
  document.body.className = "pairing";
}

/** Removes the sales from the screen. */
export function clearScreen() {
  find("store").textContent = "";
  sales.clear();
  document.body.className = "starting";
}

/** A short note at the top, for example when the connection is lost. */
export function showNote(note: string) {
  find("note").textContent = note;
}

function showSettings(settings: Settings) {
  ({ currency, soundOn } = settings);
  find("store").textContent = settings.accountName;
}

function showTotals({ today, orders }: Totals) {
  find("total").textContent = formatMoney({ minor: today, currency });
  find("orders").textContent = `${orders} ${orders === 1 ? "order" : "orders"}`;
}

/** One sale, or several sales as one big sale. */
function showSales(group: SaleMessage[]) {
  const big = group.length > 1;
  const minor = group.reduce((sum, { display }) => sum + display.minor, 0);
  const countries = [...new Set(group.map(({ country }) => country && countryNames.of(country)).filter(Boolean))];
  const products = group.flatMap(({ items }) => items.map(({ title, qty }) => `${qty} × ${title}`));
  const details = big ? [`${group.length} sales`, ...countries] : [...countries, products.join(", ")];
  find("sale-total").textContent = `+ ${formatMoney({ minor, currency: group[0]!.display.currency })}`;
  find("sale-products").textContent = details.filter(Boolean).join(" · ");
  saleCard.classList.toggle("big", big);
  saleCard.classList.add("show");
  if (soundOn) playChime(big);
}

export function show(message: ScreenMessage, now: number) {
  switch (message.type) {
    case "snapshot":
      showSettings(message.settings);
      showTotals(message.totals);
      document.body.className = "playing";
      return;
    case "sale":
      if (!isNewSale(message.id)) return;
      showTotals(message.totals);
      if (!isOld(message.occurredAt, now)) sales.add(message);
      return;
    case "totals":
      return showTotals(message.totals);
    case "settings":
      return showSettings(message.settings);
  }
}
