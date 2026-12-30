// Types and contracts shared by all apps.
export { readConfig, type Config } from "./config.ts";
export { SALES_QUEUE, type IncomingOrder, type IncomingRefund, type SalesJob } from "./jobs.ts";
export type * from "./messages.ts";
export type * from "./pairing.ts";
export { fakeMessages } from "./fake.ts";
