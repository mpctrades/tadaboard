import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { findUser, invite, readLink, logOut, openLink, readEmail, requestLogin, requestShopLogin, requireUser } from "./login.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

let mails: string[];
let accountId: string;
let storeId: string;
// New addresses for each test: Redis remembers the tries for 10 minutes.
let owner: string;
let other: string;
const addAccount = async (name: string) => (await db.account.create({ data: { name, timeZone: "Asia/Seoul", currency: "KRW" } })).id;
const addStore = async (account: string, name: string) =>
  (await db.store.create({ data: { accountId: account, platform: "SHOPIFY", domain: `${name}.myshopify.com`, name, colour: "#ffc83d" } })).id;
const shop = () => ({ id: storeId, accountId });
beforeEach(async () => {
  await db.account.deleteMany();
  await db.loginLink.deleteMany();
  accountId = await addAccount("seoul");
  storeId = await addStore(accountId, "seoul");
  owner = `owner-${randomUUID()}@example.com`;
  other = `other-${randomUUID()}@example.com`;
  mails = [];
  vi.spyOn(console, "log").mockImplementation((text) => void mails.push(text));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const lastToken = () => /token=([\w-]+)/.exec(mails.at(-1) ?? "")![1]!;
const withCookie = (cookie: string | null) => new Request("https://x/", { headers: { Cookie: `a=1; ${cookie?.split(";")[0]}` } });
const addOwner = async () => {
  expect(await requestShopLogin(shop(), owner, "en", db)).toBe("sent");
  return withCookie(await openLink(lastToken(), db));
};

test("the first person from Shopify becomes the owner, then logs in with their e-mail", async () => {
  expect(await findUser(await addOwner(), db)).toMatchObject({ email: owner, role: "OWNER", accountId });
  await requestLogin(owner, "en", db);
  expect(mails).toHaveLength(2);
  expect(await readLink(lastToken(), db)).toEqual({ email: owner, store: null, currencies: null });
  const cookie = await openLink(lastToken(), db);
  expect(cookie).toMatch(/^session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
  expect(await findUser(withCookie(cookie), db)).toMatchObject({ email: owner });
});

test("a link works once, even with two clicks at the same moment", async () => {
  await requestShopLogin(shop(), owner, "en", db);
  const cookies = await Promise.all([openLink(lastToken(), db), openLink(lastToken(), db), openLink(lastToken(), db)]);
  expect(cookies.filter(Boolean)).toHaveLength(1);
  expect(await readLink(lastToken(), db)).toBeNull();
});

test("an old link and an old session do not work", async () => {
  const request = await addOwner();
  await requestLogin(owner, "en", db);
  const past = { expiresAt: new Date(Date.now() - 1) };
  await db.loginLink.updateMany({ data: past });
  expect(await readLink(lastToken(), db)).toBeNull();
  expect(await openLink(lastToken(), db)).toBeNull();
  await db.session.updateMany({ data: past });
  expect(await findUser(request, db)).toBeNull();
});

test("an unknown e-mail receives nothing", async () => {
  await requestLogin(other, "en", db);
  expect(mails).toEqual([]);
});

test("log out ends the session on the server", async () => {
  const request = await addOwner();
  expect(await logOut(request, db)).toContain("Max-Age=0");
  expect(await findUser(request, db)).toBeNull();
  await expect(requireUser(request, db)).rejects.toMatchObject({ status: 302 });
});

test("an account has one first owner", async () => {
  await requestShopLogin(shop(), owner, "en", db);
  const first = lastToken();
  await requestShopLogin(shop(), other, "en", db);
  const cookies = await Promise.all([openLink(first, db), openLink(lastToken(), db)]);
  expect(cookies.filter(Boolean)).toHaveLength(1);
  expect(await db.user.count()).toBe(1);
  expect(await requestShopLogin(shop(), `new-${owner}`, "en", db)).toBe("ask-owner");
});

test("a member of another account cannot enter, and only their e-mail says why", async () => {
  await addOwner();
  await db.user.create({ data: { email: other, role: "MEMBER", accountId } });
  const busan = await addAccount("busan");
  expect(await requestShopLogin({ id: await addStore(busan, "busan"), accountId: busan }, other, "en", db)).toBe("sent");
  expect(mails.at(-1)).toContain("another Tadaboard account");
  expect(mails.at(-1)).not.toContain("token=");
});

test("an invited person joins as a member", async () => {
  await addOwner();
  await invite(accountId, other, "fr", db);
  expect(mails.at(-1)).toContain("Rejoignez");
  expect(await findUser(withCookie(await openLink(lastToken(), db)), db)).toMatchObject({ email: other, role: "MEMBER", accountId });
});

test("an invitation never moves a person to another account", async () => {
  await addOwner();
  const busan = await addAccount("busan");
  await invite(busan, owner, "en", db);
  expect(await findUser(withCookie(await openLink(lastToken(), db)), db)).toMatchObject({ role: "OWNER", accountId });
});

test("at most 5 e-mails to one address in 10 minutes", async () => {
  await addOwner();
  await Promise.all(Array.from({ length: 9 }, () => requestLogin(owner, "en", db)));
  expect(mails).toHaveLength(5);
});

test("the database holds no token", async () => {
  const request = await addOwner();
  await requestLogin(owner, "en", db);
  const stored = JSON.stringify([await db.loginLink.findMany(), await db.session.findMany()]);
  expect(stored).not.toContain(lastToken());
  expect(stored).not.toContain(request.headers.get("Cookie")!.split("session=")[1]);
});

test("in production: a secure cookie, and never a link in the log", async () => {
  await requestShopLogin(shop(), owner, "en", db);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PUBLIC_URL", "https://tadaboard.example.com");
  expect(await openLink(lastToken(), db)).toMatch(/; Secure$/);
  await expect(requestLogin(owner, "en", db)).rejects.toThrow("no e-mail service");
  expect(mails).toHaveLength(1);
});

test("reads an e-mail address", () => {
  expect(readEmail("  Jane.Doe@Example.COM ")).toBe("jane.doe@example.com");
  for (const wrong of ["", "jane", "jane@x", "a b@x.com", "a@x.com,b@x.com", `${"a".repeat(250)}@x.com`, null]) expect(readEmail(wrong)).toBeNull();
});
