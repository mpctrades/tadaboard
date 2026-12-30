import { Socket } from "node:net";
import { openDb } from "@tadaboard/db";
import { readConfig, SALES_QUEUE, type SalesJob } from "@tadaboard/shared";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { announce } from "./announce.ts";
import { checkStores, readCheckSettings } from "./check.ts";
import { handleSale, type Outcome } from "./sales.ts";

function canReach(address: string, defaultPort: number): Promise<boolean> {
  const { hostname, port } = new URL(address);
  return new Promise((resolve) => {
    const socket = new Socket();
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(3000, () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(Number(port) || defaultPort, hostname, () => finish(true));
  });
}

const config = readConfig(process.env);
const [postgres, redis] = await Promise.all([
  canReach(config.databaseUrl, 5432),
  canReach(config.redisUrl, 6379),
]);
console.log(`PostgreSQL: ${postgres ? "ok" : "NOT REACHABLE"} | Redis: ${redis ? "ok" : "NOT REACHABLE"}`);
if (!postgres || !redis) process.exit(1);

const db = openDb(config.databaseUrl);
const publisher = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
publisher.on("error", (error) => console.error("Live messages:", error.message || error.name));
const tellScreens = (outcome: Outcome) => announce(db, (channel, message) => publisher.publish(channel, message), outcome);
const worker = new Worker<SalesJob>(
  SALES_QUEUE,
  async (job) => {
    const outcome = await handleSale(db, job.data, config.countTestOrders);
    console.log(`Sale ${outcome.result}: ${job.id}`);
    await tellScreens(outcome);
  },
  { connection: { url: config.redisUrl } },
);
worker.on("error", (error) => console.error("Queue error:", error.message || error.name));
worker.on("failed", (job, error) =>
  console.error(`Sale failed: ${job?.id}, attempt ${job?.attemptsMade}:`, error.message),
);
await worker.waitUntilReady();
console.log("Worker ready");

// The safety check. The queue starts it, so with several workers it still runs once.
const CHECKS_QUEUE = "checks";
const EVERY = 10 * 60_000; // ms
const settings = readCheckSettings(process.env, config.countTestOrders);
const closing: (() => Promise<void>)[] = [() => worker.close()];
if (typeof settings === "string") {
  console.error(`The safety check is OFF. Missing setting: ${settings}. See .env.example`);
} else {
  const connection = { url: config.redisUrl };
  const checks = new Queue(CHECKS_QUEUE, { connection });
  const checker = new Worker(CHECKS_QUEUE, () => checkStores(db, settings, tellScreens), { connection });
  const onError = (error: Error) => console.error("Safety check queue:", error.message || error.name);
  checks.on("error", onError);
  checker.on("error", onError);
  checker.on("completed", () => console.log("Safety check done"));
  checker.on("failed", (_, error) => console.error("Safety check failed:", error.message));
  await checks.upsertJobScheduler("safety-check", { every: EVERY }, { opts: { removeOnComplete: true, removeOnFail: 100 } });
  closing.push(() => checker.close(), () => checks.close());
}

// Finishes the current work before it stops.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void Promise.all(closing.map((close) => close())).then(() => Promise.all([db.$disconnect(), publisher.quit()])).then(() => process.exit(0)));
}
