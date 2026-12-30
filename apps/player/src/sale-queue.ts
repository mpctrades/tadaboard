import type { SaleMessage } from "@tadaboard/shared";

const SHOWN = 5000; // ms. Page 11: a theme has 6 seconds at most.
const PAUSE = 500; // ms. The card leaves before the next one arrives.

type Options = {
  /** One sale, or all the sales that arrived during the last one: show them as one big sale. */
  onShow: (sales: SaleMessage[]) => void;
  onHide: () => void;
};

/** One sale at a time on the screen. The first one never waits. */
export function createSaleQueue({ onShow, onHide }: Options): { add: (sale: SaleMessage) => void; clear: () => void } {
  let waiting: SaleMessage[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const next = () => {
    timer = undefined;
    if (waiting.length === 0) return;
    const sales = waiting;
    waiting = [];
    timer = setTimeout(() => {
      onHide();
      timer = setTimeout(next, PAUSE);
    }, SHOWN);
    onShow(sales);
  };

  return {
    add(sale) {
      waiting.push(sale);
      if (!timer) next();
    },
    /** For a removed screen: its sales must never show in the next account. */
    clear() {
      clearTimeout(timer);
      timer = undefined;
      waiting = [];
      onHide();
    },
  };
}
