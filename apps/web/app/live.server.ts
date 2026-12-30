import { accountChannel, type LiveMessage } from "@tadaboard/shared";
import { Redis } from "ioredis";

// One Redis connection for all the screens of this server.

/** Receives each message, or null: read everything again. */
type Listener = (message: Exclude<LiveMessage, { type: "refresh" }> | null) => void;
export type Listen = (accountId: string, listener: Listener) => Promise<() => void>;

export function openLive(url: string): { listen: Listen; close: () => void } {
  const redis = new Redis(url);
  const listeners = new Map<string, Set<Listener>>();
  redis.on("error", (error) => console.error("Live messages:", error.message || error.name));
  redis.on("message", (channel: string, text: string) => {
    const message = JSON.parse(text) as LiveMessage;
    for (const listener of listeners.get(channel) ?? []) listener(message.type === "refresh" ? null : message);
  });
  // Redis keeps nothing for us while we are disconnected.
  let connectedBefore = false;
  redis.on("ready", () => {
    if (connectedBefore && listeners.size > 0) {
      // ioredis subscribes again by itself, but only after this event: ask too, to know when it is done.
      void redis.subscribe(...listeners.keys()).then(
        () => listeners.forEach((set) => set.forEach((listener) => listener(null))),
        () => {}, // Disconnected again: the next "ready" repairs it.
      );
    }
    connectedBefore = true;
  });

  const listen: Listen = async (accountId, listener) => {
    const channel = accountChannel(accountId);
    const set = listeners.get(channel) ?? new Set();
    listeners.set(channel, set.add(listener));
    const stop = () => {
      set.delete(listener);
      if (set.size > 0 || listeners.get(channel) !== set) return;
      listeners.delete(channel);
      redis.unsubscribe(channel).catch(() => {});
    };
    try {
      await redis.subscribe(channel);
    } catch (error) {
      stop();
      throw error;
    }
    return stop;
  };
  return { listen, close: () => redis.disconnect() };
}

let shared: ReturnType<typeof openLive> | undefined;
export const listenToAccount: Listen = (accountId, listener) => {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Missing setting: REDIS_URL. See .env.example");
  shared ??= openLive(url);
  return shared.listen(accountId, listener);
};
