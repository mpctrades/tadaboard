import type { ScreenMessage } from "@tadaboard/shared";
import { expect, test } from "vitest";
import { playStream } from "./stream.ts";

const totals = (today: number) => ({ today, orders: 1, average: today, goalPct: null });
const settings = { accountName: "Café", currency: "KRW", themeId: "aurora", soundOn: true };
const snapshot = (today: number): ScreenMessage => ({ v: 1, type: "snapshot", settings, totals: totals(today) });
const line = (message: ScreenMessage) => `data: ${JSON.stringify(message)}\n\n`;

/** A server that gives these answers, one for each connection, then says that the screen was removed. */
async function play(connections: ((signal: AbortSignal) => Response)[], silence = 1000) {
  const events: string[] = [];
  let lastNow = 0;
  const ask: typeof fetch = async (_, init) => {
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-1");
    return connections.shift()?.(init!.signal!) ?? new Response(null, { status: 401 });
  };
  await playStream("token-1", {
    ask, silence, firstPause: 1, longestPause: 5,
    onConnection: (connected) => events.push(connected ? "on" : "off"),
    onMessage: (message, now) => {
      lastNow = now;
      events.push("totals" in message ? `${message.type} ${message.totals.today}` : message.type);
    },
  });
  return { events, lastNow };
}

test("connects again after each cut, and stops when the screen was removed", async () => {
  const { events } = await play([
    () => new Response(line(snapshot(1)) + line({ v: 1, type: "ping" })),
    () => { throw new TypeError("No connection"); },
    () => new Response(null, { status: 503 }),
    () => new Response(line(snapshot(2)) + line({ v: 1, type: "revoked" }) + line(snapshot(3))),
  ]);
  expect(events).toEqual(["on", "snapshot 1", "ping", "off", "off", "off", "on", "snapshot 2"]);
});

test("reads a message that arrives in pieces, even in the middle of a letter", async () => {
  const bytes = new TextEncoder().encode(line(snapshot(1)));
  const body = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  });
  expect((await play([() => new Response(body)])).events).toEqual(["on", "snapshot 1", "off"]);
});

test("connects again when the server says nothing", async () => {
  const silent = (signal: AbortSignal) =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(line(snapshot(1))));
          signal.addEventListener("abort", () => controller.error(signal.reason));
        },
      }),
    );
  expect((await play([silent, () => new Response(line(snapshot(2)))], 30)).events).toEqual(["on", "snapshot 1", "off", "on", "snapshot 2", "off"]);
});

test("uses the clock of the server", async () => {
  const headers = { Date: "Wed, 20 Jan 2027 03:00:00 GMT" };
  const { lastNow } = await play([() => new Response(line(snapshot(1)), { headers })]);
  expect(Math.abs(lastNow - Date.parse("2027-01-20T03:00:00Z"))).toBeLessThan(500);
});
