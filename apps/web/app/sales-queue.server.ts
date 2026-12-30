import { CHECKS_QUEUE, SALES_QUEUE, type SalesJob } from "@tadaboard/shared";
import { Queue, type JobsOptions } from "bullmq";

const DAY = 24 * 60 * 60; // seconds
const MAX_WAIT = 3000; // ms. Shopify waits 5 seconds at most.

/** The same order, refund or cancellation always gets the same job id, so the queue takes it once. */
export function jobOptions(job: SalesJob): JobsOptions {
  const { externalId } = job.type === "order" ? job.order : job.type === "refund" ? job.refund : job.cancel;
  return {
    // Only the number at the end: a job id must not contain ":".
    jobId: `${job.platform}-${job.type}-${externalId.split("/").pop()}`,
    attempts: 8,
    backoff: { type: "exponential", delay: 1000 },
    // Finished jobs stay for a while, to recognise a message that is sent again.
    removeOnComplete: { age: 2 * DAY },
    removeOnFail: { age: 14 * DAY },
  };
}

const queues = new Map<string, Queue>();

function openQueue(name: string): Queue {
  const known = queues.get(name);
  if (known) return known;
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Missing setting: REDIS_URL. See .env.example");
  const queue = new Queue(name, { connection: { url, maxRetriesPerRequest: 1 } });
  queue.on("error", (error) => console.error("Queue error:", error.message || error.name));
  queues.set(name, queue);
  return queue;
}

async function addInTime(name: string, type: string, data: object, options: JobsOptions): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Redis does not answer")), MAX_WAIT);
  });
  try {
    await Promise.race([openQueue(name).add(type, data, options), tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

/** Fails when Redis does not answer in time. If the job still arrives later, its id prevents a double. */
export const addSale = (job: SalesJob): Promise<void> => addInTime(SALES_QUEUE, job.type, job, jobOptions(job));

/** Checks the stores now: a new store gets its history. If this fails, the next check does it, in 10 minutes at most. */
export const checkNow = (): Promise<void> =>
  addInTime(CHECKS_QUEUE, "now", {}, { removeOnComplete: true, removeOnFail: 100 }).catch((error: Error) =>
    console.error("The check did not start:", error.message),
  );
