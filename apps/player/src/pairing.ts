import type { PairResponse, PairStatusRequest, PairStatusResponse } from "@tadaboard/shared";

type Options = { ask?: typeof fetch; pause?: number };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Shows a code until a user accepts it, then returns the token of this screen. Never gives up. */
export async function pair(showCode: (code: string) => void, { ask = fetch, pause = 3000 }: Options = {}): Promise<string> {
  const post = (path: string, body: object = {}) =>
    ask(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  let current: PairResponse | null = null;
  for (;;) {
    try {
      if (!current) {
        const response = await post("/api/tv/pair");
        if (response.ok) {
          current = (await response.json()) as PairResponse;
          showCode(current.code);
        }
      } else {
        const response = await post("/api/tv/pair/status", { secret: current.secret } satisfies PairStatusRequest);
        if (response.status === 404) {
          current = null; // The code is over: ask for a new one at once.
          continue;
        }
        const answer = response.ok ? ((await response.json()) as PairStatusResponse) : null;
        if (answer?.status === "accepted") return answer.token;
      }
    } catch {
      // No connection: try again.
    }
    await wait(pause);
  }
}
