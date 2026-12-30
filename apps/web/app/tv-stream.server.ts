import { createHash } from "node:crypto";
import { readTotals, type Db } from "@tadaboard/db";
import type { ScreenMessage } from "@tadaboard/shared";
import { database } from "./database.server.ts";
import { listenToAccount, type Listen } from "./live.server.ts";
import { trackOnline } from "./screens.server.ts";

const MAX_WAITING = 200; // Messages. A TV that is this late has lost its connection.

/** We store this hash, never the token of a screen. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

type Options = { db?: Db; listen?: Listen; pingEvery?: number; answerWithin?: number; now?: () => Date };

/** The live stream of one TV: page 5 of the war plan. */
export async function streamToScreen(
  request: Request,
  { db = database(), listen = listenToAccount, pingEvery = 25_000, answerWithin = 3000, now = () => new Date() }: Options = {},
): Promise<Response> {
  const token = /^Bearer ([\w-]+)$/.exec(request.headers.get("Authorization") ?? "")?.[1];
  const screen = token && (await db.screen.findUnique({ where: { tokenHash: hashToken(token) } }));
  if (!screen) return new Response(null, { status: 401 });
  const { id, accountId } = screen;
  const online = trackOnline(id);

  let controller: ReadableStreamDefaultController<Uint8Array>;
  let timer: NodeJS.Timeout | undefined;
  let stopListening = () => {};
  let open = true;
  let day = "";

  const close = () => {
    if (!open) return;
    open = false;
    clearInterval(timer);
    stopListening();
    online.gone();
    try {
      controller.close();
    } catch {
      // The TV closed it first.
    }
  };
  const encoder = new TextEncoder();
  const send = (message: ScreenMessage) => {
    if (!open) return;
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(message)}\n\n`));
    if ((controller.desiredSize ?? 0) < -MAX_WAITING) close();
  };

  /** False when this screen was removed, paired again with a new token, or has just left. */
  const isPaired = async () => {
    const current = await db.screen.findFirst({ where: { id, tokenHash: screen.tokenHash }, select: { accountId: true } });
    if (current?.accountId === accountId) return open;
    // Moved to another account with its store: the TV connects again, and then listens to the new one.
    if (!current) send({ v: 1, type: "revoked" });
    close();
    return false;
  };
  const sendSnapshot = async () => {
    if (!(await isPaired())) return;
    const [account, numbers] = await Promise.all([
      db.account.findUniqueOrThrow({ where: { id: accountId } }),
      readTotals(db, accountId, now()),
    ]);
    day = numbers.day;
    // The sound switch arrives with B2-1.
    const settings = { accountName: account.name, currency: account.currency, themeId: screen.themeId, soundOn: true };
    send({ v: 1, type: "snapshot", settings, totals: numbers.totals });
  };
  const sendPing = async () => {
    if (!(await isPaired())) return;
    online.seen();
    const numbers = await readTotals(db, accountId, now());
    // Midnight: the total starts again at 0, even with no sale.
    if (numbers.day !== day) send({ v: 1, type: "totals", totals: numbers.totals });
    day = numbers.day;
    send({ v: 1, type: "ping" });
  };

  // One step after the other, so the messages keep their order. The snapshot is
  // first, and is read after we listen: no sale can fall between the two.
  let start = () => {};
  let steps = new Promise<void>((resolve) => (start = resolve));
  const next = (step: () => Promise<void> | void) => {
    steps = steps
      .then(() => (open ? step() : undefined))
      .catch((error: Error) => {
        console.error("TV stream stopped:", error.message);
        close(); // The TV connects again, and gets a new snapshot.
      });
  };
  next(sendSnapshot);

  const body = new ReadableStream<Uint8Array>({
    start: (c) => void (controller = c),
    cancel: close,
  });
  request.signal.addEventListener("abort", close);
  if (request.signal.aborted) close(); // The TV left while we read its token.

  try {
    stopListening = await inTime(
      listen(accountId, (message) => next(() => (message ? send(message) : sendSnapshot()))),
      answerWithin,
    );
  } catch (error) {
    console.error("TV stream refused:", (error as Error).message);
    close();
    return new Response(null, { status: 503 });
  }
  if (open) timer = setInterval(() => next(sendPing), pingEvery);
  else stopListening();
  if (open) online.seen();
  start();

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      // no-transform: a compressing proxy would keep the messages back.
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

/** Gives up after some time, and stops listening if the answer still comes later. */
async function inTime(listening: Promise<() => void>, ms: number): Promise<() => void> {
  let timer: NodeJS.Timeout | undefined;
  let late = false;
  listening.then((stop) => late && stop(), () => {});
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      late = true;
      reject(new Error("Redis does not answer"));
    }, ms);
  });
  return Promise.race([listening, tooLate]).finally(() => clearTimeout(timer));
}
