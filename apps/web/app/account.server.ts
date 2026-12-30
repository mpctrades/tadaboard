import { changeTimeZone, type Db } from "@tadaboard/db";
import { accountChannel, readConfig, type LiveMessage } from "@tadaboard/shared";
import { database } from "./database.server.ts";
import type { User } from "./login.server.ts";
import { redis } from "./redis.server.ts";

/** The time zones to choose from. Keeps the current one, even if this list does not know it. */
export function timeZones(current: string): string[] {
  return [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone"), current])].sort();
}

export type AccountError = "wrongName" | "wrongTimeZone";

/** Saves the name and the time zone. Returns what is wrong, or null. */
export async function saveAccount(
  user: User,
  form: { name: unknown; timeZone: unknown },
  db: Db = database(),
  publish: (channel: string, message: string) => Promise<unknown> = (...message) => redis().publish(...message),
): Promise<AccountError | null> {
  const id = user.accountId;
  const account = await db.account.findUniqueOrThrow({ where: { id } });
  const name = typeof form.name === "string" ? form.name.trim() : "";
  if (name.length < 1 || name.length > 60) return "wrongName";
  const { timeZone } = form;
  if (typeof timeZone !== "string" || !timeZones(account.timeZone).includes(timeZone)) return "wrongTimeZone";

  const { countTestOrders } = readConfig(process.env);
  await db.$transaction(
    async (tx) => {
      await tx.account.update({ where: { id }, data: { name } });
      if (timeZone !== account.timeZone) await changeTimeZone(tx, id, timeZone, countTestOrders);
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
  // The change is saved: without Redis, the TVs show it at their next connection.
  const message: LiveMessage = { v: 1, type: "refresh" };
  await publish(accountChannel(id), JSON.stringify(message)).catch((error: Error) =>
    console.error("The screens were not told:", error.message),
  );
  return null;
}

export type Person = { email: string; role: "OWNER" | "MEMBER" | "INVITED" };

export async function readTeam(accountId: string, db: Db = database()): Promise<Person[]> {
  const [users, links] = await Promise.all([
    db.user.findMany({ where: { accountId }, orderBy: [{ role: "asc" }, { email: "asc" }] }),
    db.loginLink.findMany({ where: { accountId, role: "MEMBER", expiresAt: { gt: new Date() } }, orderBy: { email: "asc" } }),
  ]);
  return [...users.map(({ email, role }) => ({ email, role })), ...links.map(({ email }) => ({ email, role: "INVITED" as const }))];
}

/** Removes a member or an invitation. Their sessions end at once. The owner always stays. */
export async function removePerson(accountId: string, email: string, db: Db = database()): Promise<void> {
  // The links first: an invitation opened at this moment must not bring the person back.
  await db.$transaction([
    db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`email:${email}`}, 0))`,
    db.loginLink.deleteMany({ where: { accountId, email, role: "MEMBER" } }),
    db.user.deleteMany({ where: { accountId, email, role: "MEMBER" } }),
  ]);
}
