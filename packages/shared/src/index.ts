// Types and contracts shared by all apps.
export { accountChannel, type LiveMessage } from "./channel.ts";
export { readConfig, type Config } from "./config.ts";
export { CHECKS_QUEUE, SALES_QUEUE, type IncomingCancel, type IncomingOrder, type IncomingRefund, type OrderItem, type SalesJob } from "./jobs.ts";
export type * from "./messages.ts";
export type * from "./pairing.ts";
export { fakeMessages } from "./fake.ts";
