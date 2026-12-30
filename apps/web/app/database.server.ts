import { openDb, type Db } from "@tadaboard/db";

let shared: Db | undefined;

/** One connection pool for the whole website. */
export function database(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing setting: DATABASE_URL. See .env.example");
  return (shared ??= openDb(url));
}
