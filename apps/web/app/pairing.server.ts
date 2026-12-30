import { createHmac, randomBytes, randomInt } from "node:crypto";
import type { Db } from "@tadaboard/db";
import type { PairResponse, PairStatusResponse } from "@tadaboard/shared";
import { database } from "./database.server.ts";
import { readMerchant, readText } from "./merchant.server.ts";
import { countTry } from "./tries.server.ts";
import { hashToken } from "./tv-stream.server.ts";

// Pairing: page 5 of the war plan. The TV shows a code, the user types it, and
// the TV receives its token. Only the TV knows the secret that collects it.

const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // No 0 O 1 I L: they look the same on a TV.
const VALID = 10 * 60_000;
const WRONG_CODES = 10; // For each account, in 10 minutes.

const json = (body: PairResponse | PairStatusResponse) => Response.json(body, { headers: { "Cache-Control": "no-store" } });

/** POST /api/tv/pair */
export async function startPairing(db: Db = database()): Promise<Response> {
  await db.pairingCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const secret = randomBytes(32).toString("base64url");
  for (;;) {
    const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
    const data = { code, secretHash: hashToken(secret), expiresAt: new Date(Date.now() + VALID) };
    const { count } = await db.pairingCode.createMany({ data, skipDuplicates: true });
    if (count === 1) return json({ code, secret });
  }
}

/** POST /api/tv/pair/status. 404 means: this code is over, ask for a new one. */
export async function pairingStatus(request: Request, db: Db = database()): Promise<Response> {
  const secret = await readText(request, "secret");
  if (!secret) return new Response(null, { status: 400 });
  const pairing = await db.pairingCode.findUnique({ where: { secretHash: hashToken(secret) } });
  if (!pairing || pairing.expiresAt < new Date()) return new Response(null, { status: 404 });
  if (!pairing.screenId) return json({ status: "waiting" });
  // Made from the secret, so the TV gets the same token again if this answer is lost.
  const token = createHmac("sha256", secret).update("screen token").digest("base64url");
  await db.screen.updateMany({ where: { id: pairing.screenId, tokenHash: null }, data: { tokenHash: hashToken(token) } });
  return json({ status: "accepted", token });
}

/** The merchant typed the code of a TV in our page inside Shopify. */
export async function acceptCode(request: Request, db: Db = database()): Promise<Response> {
  const store = await readMerchant(request, db);
  if (store instanceof Response) return store;

  const result = await addByCode(store.accountId, await readText(request, "code"), db);
  return new Response(null, { status: { added: 204, wrongCode: 404, tooManyCodes: 429 }[result] });
}

/** Adds the TV that shows this code to the account. */
export async function addByCode(accountId: string, typed: unknown, db: Db = database()): Promise<"added" | "wrongCode" | "tooManyCodes"> {
  const tried = await countTry(`pair:${accountId}`, WRONG_CODES);
  if (!tried) return "tooManyCodes";
  const code = typeof typed === "string" ? typed.toUpperCase().replace(/[\s-]/g, "") : "";
  if (!(await addScreen(db, accountId, code))) return "wrongCode";
  await tried.forgive();
  return "added";
}

/** Returns false when the code is wrong, over, or used by another account. */
function addScreen(db: Db, accountId: string, code: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    // Locks the code: a double click must not add two screens.
    const [pairing] = await tx.$queryRaw<{ screenId: string | null }[]>`
      SELECT "screenId" FROM "pairing_code" WHERE "code" = ${code} AND "expiresAt" > ${new Date().toISOString()}::timestamptz FOR UPDATE`;
    if (!pairing) return false;
    if (pairing.screenId) return (await tx.screen.count({ where: { id: pairing.screenId, accountId } })) === 1;
    const number = (await tx.screen.count({ where: { accountId } })) + 1;
    const screen = await tx.screen.create({ data: { accountId, name: `TV ${number}`, themeId: "aurora" } });
    // More time, in case the TV is offline just now.
    await tx.pairingCode.update({ where: { code }, data: { screenId: screen.id, expiresAt: new Date(Date.now() + VALID) } });
    return true;
  });
}
