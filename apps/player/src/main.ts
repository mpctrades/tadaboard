// The TV screen. Today it plays fake sales in a loop.
// Pairing and the live stream arrive in sprint 1 (C1-1).
import { fakeMessages, type ScreenMessage, type Settings, type Totals } from "@tadaboard/shared";
import { formatMoney } from "./money.ts";

const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: #${id}`);
  return element;
};
const saleCard = find("sale");

function showSettings(settings: Settings) {
  find("store").textContent = settings.storeName;
}

function showTotals({ net, orders }: Totals) {
  find("total").textContent = formatMoney(net);
  find("orders").textContent = `${orders} ${orders === 1 ? "order" : "orders"}`;
}

function show(message: ScreenMessage) {
  switch (message.type) {
    case "snapshot":
      showSettings(message.settings);
      showTotals(message.totals);
      break;
    case "sale":
      find("sale-total").textContent = `+ ${formatMoney(message.sale.total)}`;
      find("sale-products").textContent = message.sale.products
        .map(({ title, quantity }) => `${quantity} × ${title}`)
        .join(", ");
      saleCard.classList.add("show");
      break;
    case "totals":
      showTotals(message.totals);
      break;
    case "settings":
      showSettings(message.settings);
      break;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

for (;;) {
  for (const message of fakeMessages) {
    show(message);
    // The total follows one second after its sale, then the sale card leaves.
    await wait(message.type === "sale" ? 1000 : 4000);
    if (message.type !== "sale") {
      saleCard.classList.remove("show");
      await wait(1000);
    }
  }
}
