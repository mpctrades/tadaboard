import type { Db } from "@tadaboard/db";
import { openTestDb } from "@tadaboard/db/test-db";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { listenToAccount } from "./live.server.ts";
import { startPairing, addByCode } from "./pairing.server.ts";
import { readScreens, removeScreen, renameScreen } from "./screens.server.ts";
import { hashToken, streamToScreen } from "./tv-stream.server.ts";

let db: Db;
let remove: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, remove } = await openTestDb());
}, 60_000);
afterAll(() => remove?.());

const addAccount = async (name: string) => (await db.account.create({ data: { name, timeZone: "Asia/Seoul", currency: "KRW" } })).id;
const addScreen = async (accountId: string, name: string) =>
  (await db.screen.create({ data: { accountId, name, themeId: "aurora", tokenHash: hashToken(name) } })).id;
let seoul: string;
let busan: string;
beforeEach(async () => {
  await db.account.deleteMany();
  seoul = await addAccount("seoul");
  busan = await addAccount("busan");
});

/** A TV that is connected. "next" reads one message, and gives null at the end. */
async function connect(token: string) {
  const leave = new AbortController();
  const request = new Request("https://x/", { signal: leave.signal, headers: { Authorization: `Bearer ${token}` } });
  const response = await streamToScreen(request, { db, listen: listenToAccount });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  const next = async () => {
    const { value } = await reader.read();
    return value ? JSON.parse(value.slice(6)).type : null;
  };
  expect(await next()).toBe("snapshot");
  return { next, leave: () => leave.abort() };
}
const names = async (accountId: string) => (await readScreens(accountId, db)).map(({ name, online }) => `${name} ${online ? "on" : "off"}`);

test("shows the TVs of this account only, and which are connected", async () => {
  await addScreen(seoul, "Shop");
  await addScreen(seoul, "Office");
  await addScreen(busan, "Other");
  const tv = await connect("Shop");
  await vi.waitFor(async () => expect(await names(seoul)).toEqual(["Shop on", "Office off"]));
  tv.leave();
  await vi.waitFor(async () => expect(await names(seoul)).toEqual(["Shop off", "Office off"]));
});

test("a TV that connects again stays connected when its old stream ends", async () => {
  await addScreen(seoul, "Shop");
  const old = await connect("Shop");
  const tv = await connect("Shop");
  old.leave();
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(await names(seoul)).toEqual(["Shop on"]);
  tv.leave();
});

test("a removed TV stops at once, the others continue", async () => {
  const id = await addScreen(seoul, "Shop");
  await addScreen(seoul, "Office");
  const [shop, office] = [await connect("Shop"), await connect("Office")];
  await removeScreen(seoul, id, db);
  expect(await shop.next()).toBe("revoked");
  expect(await shop.next()).toBeNull();
  expect(await office.next()).toBe("snapshot");
  expect((await readScreens(seoul, db)).map(({ name }) => name)).toEqual(["Office"]);
  office.leave();
});

test("nobody can rename or remove a TV of another account", async () => {
  const id = await addScreen(busan, "Other");
  await renameScreen(seoul, id, "Mine", db);
  await removeScreen(seoul, id, db);
  expect(await names(busan)).toEqual(["Other off"]);
});

test("renames a TV, and refuses a wrong name", async () => {
  const id = await addScreen(seoul, "Shop");
  expect(await renameScreen(seoul, id, "  Kitchen ", db)).toBe(true);
  for (const name of ["", "  ", "x".repeat(41), null]) expect(await renameScreen(seoul, id, name, db)).toBe(false);
  await removeScreen(seoul, "not-an-id", db);
  expect(await names(seoul)).toEqual(["Kitchen off"]);
});

test("adds a TV with its code", async () => {
  const { code } = await (await startPairing(db)).json();
  expect(await addByCode(seoul, "WRONG2", db)).toBe("wrongCode");
  expect(await addByCode(seoul, code.toLowerCase(), db)).toBe("added");
  expect(await names(seoul)).toEqual(["TV 1 off"]);
  expect(await names(busan)).toEqual([]);
});
