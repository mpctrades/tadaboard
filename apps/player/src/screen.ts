import type { ScreenMessage, Settings, Totals } from "@tadaboard/shared";
import { formatMoney } from "./money.ts";
import { createSeen, isOld } from "./seen.ts";
import { playChime } from "./sound.ts";

// What the TV draws. The themes replace this with C1-2.

const SALE_SHOWN = 5000; // ms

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
let hideSale: ReturnType<typeof setTimeout> | undefined;

export function showCode(code: string) {
  // Two groups of 3 are easier to read from far away.
  find("code").textContent = `${code.slice(0, 3)} ${code.slice(3)}`;
  document.body.className = "pairing";
}

/** Removes the sales from the screen. */
export function clearScreen() {
  find("store").textContent = "";
  saleCard.classList.remove("show");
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

export function show(message: ScreenMessage, now: number) {
  switch (message.type) {
    case "snapshot":
      showSettings(message.settings);
      showTotals(message.totals);
      document.body.className = "playing";
      return;
    case "sale": {
      if (!isNewSale(message.id)) return;
      showTotals(message.totals);
      if (isOld(message.occurredAt, now)) return;
      const products = message.items.map(({ title, qty }) => `${qty} × ${title}`).join(", ");
      const country = message.country && countryNames.of(message.country);
      find("sale-total").textContent = `+ ${formatMoney(message.display)}`;
      find("sale-products").textContent = [country, products].filter(Boolean).join(" · ");
      saleCard.classList.add("show");
      clearTimeout(hideSale);
      hideSale = setTimeout(() => saleCard.classList.remove("show"), SALE_SHOWN);
      if (soundOn) playChime();
      return;
    }
    case "totals":
      return showTotals(message.totals);
    case "settings":
      return showSettings(message.settings);
  }
}
