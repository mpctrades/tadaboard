import { expect, test } from "vitest";
import { pair } from "./pairing.ts";

test("shows a code, survives a cut, shows a new code when it is over, then gets the token", async () => {
  const answers: (() => Response)[] = [
    () => { throw new TypeError("No connection"); },
    () => Response.json({ code: "ABC234", secret: "secret-1" }),
    () => Response.json({ status: "waiting" }),
    () => { throw new TypeError("No connection"); },
    () => new Response(null, { status: 500 }),
    () => new Response(null, { status: 404 }), // The code is over.
    () => Response.json({ code: "XYZ789", secret: "secret-2" }),
    () => Response.json({ status: "accepted", token: "token-1" }),
  ];
  const codes: string[] = [];
  const calls: string[] = [];
  const ask: typeof fetch = async (path, init) => {
    calls.push(`${path} ${init?.body}`);
    return answers.shift()!();
  };
  expect(await pair((code) => codes.push(code), { ask, pause: 1 })).toBe("token-1");
  expect(codes).toEqual(["ABC234", "XYZ789"]);
  expect(calls.at(-1)).toBe('/api/tv/pair/status {"secret":"secret-2"}');
});
