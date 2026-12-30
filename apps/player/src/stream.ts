import type { ScreenMessage } from "@tadaboard/shared";

type Options = {
  /** "now" is the time of the server: the clock of a TV can be wrong. */
  onMessage: (message: ScreenMessage, now: number) => void;
  onConnection: (connected: boolean) => void;
  ask?: typeof fetch;
  /** The server sends a ping every 25 seconds: after 60 seconds of silence, connect again. */
  silence?: number;
  firstPause?: number;
  longestPause?: number;
};

/** Plays the live stream, and connects again after each cut. Ends only when this screen was removed. */
export async function playStream(token: string, options: Options): Promise<void> {
  const { onConnection, firstPause = 1000, longestPause = 10_000 } = options;
  let failures = 0;
  for (;;) {
    const end = await connectOnce(token, options, () => {
      failures = 0;
      onConnection(true);
    });
    if (end === "removed") return;
    onConnection(false);
    const pause = Math.min(firstPause * 2 ** failures++, longestPause);
    // Not all the TVs at the same moment after a restart of the server.
    await new Promise((resolve) => setTimeout(resolve, pause * (0.5 + Math.random() / 2)));
  }
}

async function connectOnce(
  token: string,
  { onMessage, ask = fetch, silence = 60_000 }: Options,
  onOpen: () => void,
): Promise<"removed" | "cut"> {
  const cut = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stillAlive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => cut.abort(), silence);
  };
  try {
    stillAlive();
    const response = await ask("/api/tv/stream", { headers: { Authorization: `Bearer ${token}` }, signal: cut.signal });
    if (response.status === 401) return "removed";
    if (!response.ok || !response.body) return "cut";
    const connectedAt = performance.now();
    const serverTime = Date.parse(response.headers.get("Date") ?? "") || Date.now();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return "cut";
      stillAlive();
      text += decoder.decode(value, { stream: true });
      const events = text.split("\n\n");
      text = events.pop() ?? ""; // The end of a message can arrive later.
      for (const event of events) {
        if (!event.startsWith("data: ")) continue;
        const message = JSON.parse(event.slice(6)) as ScreenMessage;
        if (message.type === "revoked") return "removed";
        if (message.type === "snapshot") onOpen();
        onMessage(message, serverTime + performance.now() - connectedAt);
      }
    }
  } catch {
    return "cut";
  } finally {
    clearTimeout(timer);
    cut.abort();
  }
}
