import { randomBytes } from "node:crypto";
import { moveStore, type Db } from "@tadaboard/db";
import { readConfig } from "@tadaboard/shared";
import { redirect } from "react-router";
import { database } from "./database.server.ts";
import { sendMail } from "./mail.server.ts";
import { mailTexts } from "./mail-texts.server.ts";
import { refreshScreens } from "./refresh.server.ts";
import type { Language } from "./texts.ts";
import { countTry } from "./tries.server.ts";
import { hashToken } from "./tv-stream.server.ts";

// Login by e-mail link: no password. The database holds only hashes of the links and cookies.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LINK_VALID = 15 * MINUTE;
const INVITATION_VALID = 7 * DAY;
const SESSION_DAYS = 30;
const MAILS = 5; // For each e-mail address, in 10 minutes.
const COOKIE = "session";

export type User = { id: string; email: string; role: "OWNER" | "MEMBER"; accountId: string };

/** The address as we store it, or null when it cannot be one. */
export function readEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(email) ? email : null;
}

function website(): string {
  if (process.env.NODE_ENV !== "production") return "http://localhost:5173";
  // Never from the request: an attacker could put another site in the link.
  if (!process.env.PUBLIC_URL) throw new Error("Missing setting: PUBLIC_URL. See .env.example");
  return process.env.PUBLIC_URL;
}

/** What else the link does: a new person joins an account, or a store joins the account of its owner. */
type Extra = { accountId: string; role: User["role"] } | { storeId: string };

async function sendLink(db: Db, email: string, language: Language, extra?: Extra): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const kind = !extra ? "login" : "storeId" in extra ? "addStore" : extra.role === "MEMBER" ? "invitation" : "login";
  await db.loginLink.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const expiresAt = new Date(Date.now() + (kind === "invitation" ? INVITATION_VALID : LINK_VALID));
  await db.loginLink.create({ data: { tokenHash: hashToken(token), email, expiresAt, ...extra } });
  const link = new URL(`/login/link?token=${token}`, website()).href;
  const { subject, text } = mailTexts[language][kind];
  await sendMail({ to: email, subject, text: text(link) });
}

/** The login page. The visitor always sees the same answer: it must not tell who has an account. */
export async function requestLogin(email: string, language: Language, db: Db = database()): Promise<void> {
  if (!(await countTry(`mail:${hashToken(email)}`, MAILS))) return;
  if (await db.user.findUnique({ where: { email } })) await sendLink(db, email, language);
}

/**
 * Our page inside Shopify: Shopify has checked that this person manages the store.
 * The first one becomes the owner of the account. If they already own another
 * account, the link adds this store to it. "ask-owner": the account has an owner,
 * and this person is not in the team.
 */
export async function requestShopLogin(
  store: { id: string; accountId: string },
  email: string,
  language: Language,
  db: Db = database(),
): Promise<"sent" | "ask-owner" | "too-many"> {
  const { accountId } = store;
  if (!(await countTry(`mail:${hashToken(email)}`, MAILS))) return "too-many";
  const [user, owner] = await Promise.all([
    db.user.findUnique({ where: { email } }),
    db.user.findFirst({ where: { accountId, role: "OWNER" } }),
  ]);
  if (owner && user?.accountId !== accountId) return "ask-owner";
  if (user && user.accountId !== accountId && user.role === "OWNER") {
    await sendLink(db, email, language, { storeId: store.id });
  } else if (user && user.accountId !== accountId) {
    // One person has one account, and a member cannot add a store. Only the e-mail says so, or a merchant could look for our customers.
    await sendMail({ to: email, ...mailTexts[language].otherAccount });
  } else {
    await sendLink(db, email, language, user ? undefined : { accountId, role: "OWNER" });
  }
  return "sent";
}

/** The owner adds a person to the team. The person joins when they open the link. */
export async function invite(accountId: string, email: string, language: Language, db: Db = database()): Promise<"sent" | "too-many"> {
  if (!(await countTry(`mail:${hashToken(email)}`, MAILS)) || !(await countTry(`invite:${accountId}`, 20))) return "too-many";
  const user = await db.user.findUnique({ where: { email } });
  if (user?.accountId === accountId) return "sent"; // Already in the team.
  await db.loginLink.deleteMany({ where: { email, accountId } });
  await sendLink(db, email, language, { accountId, role: "MEMBER" });
  return "sent";
}

export type LinkInfo = { email: string; store: string | null; currencies: [store: string, account: string] | null };

/** What the link does. Null when it is wrong, used or too old. Does not use the link. */
export async function readLink(token: string, db: Db = database()): Promise<LinkInfo | null> {
  const link = await db.loginLink.findUnique({ where: { tokenHash: hashToken(token) }, include: { store: { include: { account: true } } } });
  if (!link || link.expiresAt < new Date()) return null;
  const { email, store } = link;
  if (!store) return { email, store: null, currencies: null };
  const user = await db.user.findUnique({ where: { email }, include: { account: true } });
  if (!user) return null;
  const currencies: [string, string] = [store.account.currency, user.account.currency];
  return { email, store: store.name, currencies: currencies[0] === currencies[1] ? null : currencies };
}

/** Uses the link. Returns the cookie of the new session, or null. */
export async function openLink(token: string, db: Db = database()): Promise<string | null> {
  const { countTestOrders } = readConfig(process.env);
  let movedFrom: string | undefined;
  const user = await db.$transaction(async (tx) => {
    const found = await tx.loginLink.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!found) return null;
    // One at a time for each address: two links must not create two people, and
    // removePerson takes the same lock.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`email:${found.email}`}, 0))`;
    // Deleting it makes it work once, even with two clicks at the same moment.
    const [link] = await tx.$queryRaw<{ email: string; accountId: string | null; role: User["role"] | null; storeId: string | null; valid: boolean }[]>`
      DELETE FROM "login_link" WHERE "tokenHash" = ${hashToken(token)}
      RETURNING "email", "accountId", "role"::text AS "role", "storeId", "expiresAt" > ${new Date().toISOString()}::timestamptz AS "valid"`;
    if (!link?.valid) return null;
    const { email, accountId, role, storeId } = link;
    // Two people at the same moment must not both become the owner.
    if (accountId) await tx.$executeRaw`SELECT 1 FROM "account" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const known = await tx.user.findUnique({ where: { email } });
    if (storeId) {
      if (known?.role !== "OWNER") return null;
      const store = await tx.store.findUniqueOrThrow({ where: { id: storeId } });
      if (!(await moveStore(tx, storeId, store.accountId, known.accountId, countTestOrders))) return null;
      movedFrom = store.accountId;
      return known;
    }
    if (known || !accountId || !role) return known;
    if (role === "OWNER" && (await tx.user.count({ where: { accountId, role } })) > 0) return null;
    await tx.loginLink.deleteMany({ where: { email, accountId } });
    return tx.user.create({ data: { email, accountId, role } });
  }, { maxWait: 10_000, timeout: 60_000 });
  if (!user) return null;
  if (movedFrom) await Promise.all([refreshScreens(movedFrom), refreshScreens(user.accountId)]);
  const cookie = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({ data: { tokenHash: hashToken(cookie), userId: user.id, expiresAt } });
  return setCookie(cookie, SESSION_DAYS * 24 * 60 * 60);
}

function setCookie(value: string, seconds: number): string {
  // Lax: another site cannot send a form in the name of our user.
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`;
}

const readCookie = (request: Request) =>
  new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("Cookie") ?? "")?.[1];

export async function findUser(request: Request, db: Db = database()): Promise<User | null> {
  const cookie = readCookie(request);
  if (!cookie) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(cookie) }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  const { id, email, role, accountId } = session.user;
  return { id, email, role, accountId };
}

/** For every page and every form of the dashboard. Without a login, goes to the login page. */
export async function requireUser(request: Request, db: Db = database()): Promise<User> {
  const user = await findUser(request, db);
  if (!user) throw redirect("/login");
  return user;
}

/** Ends this session on the server too, so a stolen cookie stops working. Returns the empty cookie. */
export async function logOut(request: Request, db: Db = database()): Promise<string> {
  const cookie = readCookie(request);
  if (cookie) await db.session.deleteMany({ where: { tokenHash: hashToken(cookie) } });
  return setCookie("", 0);
}
