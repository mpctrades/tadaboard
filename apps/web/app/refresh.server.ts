import { accountChannel, type LiveMessage } from "@tadaboard/shared";
import { redis } from "./redis.server.ts";

/**
 * The user changed something: each connected TV of the account reads everything
 * again. The change is already saved, so without Redis the TVs only see it later.
 */
export async function refreshScreens(accountId: string): Promise<void> {
  const message: LiveMessage = { v: 1, type: "refresh" };
  await redis()
    .publish(accountChannel(accountId), JSON.stringify(message))
    .catch((error: Error) => console.error("The screens were not told:", error.message));
}
