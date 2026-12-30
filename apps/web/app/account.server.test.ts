import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { readTeam, removePerson, saveAccount, timeZones } from "./account.server.ts";
import { findUser, invite, openLink, type User } from "./login.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

let owner: User;
let other: User;
let storeId: string;
let mails: string[];
const addOwner = async (name: string): Promise<User> => {
  const { id: accountId } = await db.account.create({ data: { name, timeZone: "Asia/Seoul", currency: "KRW" } });
  return db.user.create({ data: { email: `${name}-${randomUUID()}@example.com`, role: "OWNER", accountId } });
};
beforeEach(async () => {
  await db.account.deleteMany();
  owner = await addOwner("seoul");
  other = await addOwner("busan");
  const store = { platform: "SHOPIFY", domain: "seoul.myshopify.com", name: "Seoul", colour: "#ffc83d" } as const;
  storeId = (await db.store.create({ data: { ...store, accountId: owner.accountId } })).id;
  mails = [];
  vi.spyOn(console, "log").mockImplementation((text) => void mails.push(text));
});
afterEach(() => vi.restoreAllMocks());

const save = (form: { name?: unknown; timeZone?: unknown }, publish = vi.fn(async () => 1)) =>
  saveAccount(owner, { name: "Seoul", timeZone: "Asia/Seoul", ...form }, db, publish);
const addOrder = (createdAt: string, amount: number, refund?: { createdAt: string; amount: number }) =>
  db.order.create({
    data: {
      storeId, externalId: randomUUID(), amount, currency: "KRW", displayAmount: amount, displayCurrency: "KRW", country: "KR",
      channel: "ONLINE", isTest: false, createdAt,
      refunds: refund && { create: { externalId: randomUUID(), amount: refund.amount, displayAmount: refund.amount, createdAt: refund.createdAt } },
    },
  });
const days = async () =>
  (await db.dailyTotal.findMany({ orderBy: { day: "asc" } })).map((t) => `${t.day.toISOString().slice(0, 10)} ${t.amount}, ${t.orders}`);

test("saves the name, and tells the screens of this account only", async () => {
  const publish = vi.fn(async () => 1);
  expect(await save({ name: "  My shop " }, publish)).toBeNull();
  expect(await db.account.findMany({ orderBy: { name: "asc" }, select: { name: true } })).toEqual([{ name: "My shop" }, { name: "busan" }]);
  expect(publish.mock.calls).toEqual([[`account:${owner.accountId}`, '{"v":1,"type":"refresh"}']]);
});

test("a new time zone counts all the days again", async () => {
  await addOrder("2027-01-19T20:00:00Z", 1000); // 05:00 on the 20th in Seoul, 21:00 on the 19th in Paris.
  await addOrder("2027-01-20T10:00:00Z", 500, { createdAt: "2027-01-21T16:00:00Z", amount: 200 });
  expect(await save({ timeZone: "Europe/Paris" })).toBeNull();
  expect(await days()).toEqual(["2027-01-19 1000, 1", "2027-01-20 500, 1", "2027-01-21 -200, 0"]);
  expect(await save({ timeZone: "Asia/Seoul" })).toBeNull();
  expect(await days()).toEqual(["2027-01-20 1500, 2", "2027-01-22 -200, 0"]);
});

test("refuses a wrong name or time zone, and changes nothing", async () => {
  for (const name of ["", "   ", "x".repeat(61), null]) expect(await save({ name })).toBe("wrongName");
  for (const timeZone of ["Mars/Base", "+07:00", "", null]) expect(await save({ timeZone })).toBe("wrongTimeZone");
  expect(await db.account.findUnique({ where: { id: owner.accountId } })).toMatchObject({ name: "seoul", timeZone: "Asia/Seoul" });
});

test("the database knows every time zone of the list", async () => {
  const known = await db.$queryRaw<{ name: string }[]>`SELECT "name" FROM pg_timezone_names`;
  const names = new Set(known.map(({ name }) => name));
  expect(timeZones("Asia/Seoul").filter((zone) => !names.has(zone))).toEqual([]);
});

test("the change is saved even when the screens cannot be told", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await save({ name: "New" }, vi.fn(async () => Promise.reject(new Error("no Redis"))))).toBeNull();
  expect(error).toHaveBeenCalledOnce();
});

test("the team shows its people and its invitations, not those of others", async () => {
  const email = `new-${randomUUID()}@example.com`; // Redis remembers the tries for 10 minutes.
  await invite(owner.accountId, email, "en", db);
  expect(await readTeam(owner.accountId, db)).toEqual([{ email: owner.email, role: "OWNER" }, { email, role: "INVITED" }]);
  expect(await readTeam(other.accountId, db)).toEqual([{ email: other.email, role: "OWNER" }]);
});

test("a removed person is logged out, and an old invitation does not bring them back", async () => {
  const email = `member-${randomUUID()}@example.com`;
  const token = () => /token=([\w-]+)/.exec(mails.at(-1)!)![1]!;
  await invite(owner.accountId, email, "en", db);
  const cookie = await openLink(token(), db);
  const request = new Request("https://x/", { headers: { Cookie: cookie!.split(";")[0]! } });
  expect(await findUser(request, db)).toMatchObject({ email });
  await removePerson(owner.accountId, email, db);
  expect(await findUser(request, db)).toBeNull();

  await invite(owner.accountId, email, "en", db);
  await removePerson(owner.accountId, email, db);
  expect(await openLink(token(), db)).toBeNull();
  expect(await readTeam(owner.accountId, db)).toHaveLength(1);
});

test("nobody can remove an owner, or a person of another account", async () => {
  await removePerson(owner.accountId, owner.email, db);
  const member = await db.user.create({ data: { email: `m-${randomUUID()}@example.com`, role: "MEMBER", accountId: other.accountId } });
  await removePerson(owner.accountId, member.email, db);
  expect(await db.user.count()).toBe(3);
});
