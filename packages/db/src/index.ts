import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";

export { decrypt, encrypt } from "./secret.ts";

export type Db = PrismaClient;

export const openDb = (url: string): Db => new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
