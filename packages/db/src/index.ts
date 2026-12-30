import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";

export { changeTimeZone, countDay, moveStore } from "./count.ts";
export { lockShop } from "./lock.ts";
export { decrypt, encrypt } from "./secret.ts";
export { readTotals } from "./totals.ts";

export type Db = PrismaClient;

export const openDb = (url: string): Db => new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
