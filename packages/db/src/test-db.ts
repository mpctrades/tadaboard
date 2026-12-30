import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { openDb, type Db } from "./index.ts";

/** For tests only: an empty database of its own. Call "remove" at the end. */
export async function openTestDb(): Promise<{ db: Db; remove: () => Promise<void> }> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing setting: DATABASE_URL. See .env.example");
  const name = `tadaboard_test_${randomUUID()}`;
  const admin = openDb(url);
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  const testUrl = new URL(url);
  testUrl.pathname = name;
  const db = openDb(testUrl.href);
  const remove = async () => {
    await db.$disconnect();
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.$disconnect();
  };
  try {
    execFileSync("npm", ["run", "migrate"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, DATABASE_URL: testUrl.href },
    });
  } catch (error) {
    await remove();
    throw error;
  }
  return { db, remove };
}
