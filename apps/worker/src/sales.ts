import type { SalesJob } from "@tadaboard/shared";

/** Handles one order or refund from the queue. Only logs it: A1-3 stores it and counts the totals. */
export async function handleSale(job: SalesJob): Promise<void> {
  const { storeDomain } = job;
  if (job.type === "order") console.log("Order received", JSON.stringify({ storeDomain, ...job.order }));
  else console.log("Refund received", JSON.stringify({ storeDomain, ...job.refund }));
}
