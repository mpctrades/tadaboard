import type { Money } from "@tadaboard/shared";

/** Money for people: 1250 EUR gives "€12.50", 1250 KRW gives "₩1,250". */
export function formatMoney({ minor, currency }: Money): string {
  const format = new Intl.NumberFormat("en", { style: "currency", currency });
  const decimals = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(minor / 10 ** decimals);
}
