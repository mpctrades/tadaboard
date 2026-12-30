import { SALES_QUEUE, type SalesJob } from "@tadaboard/shared";
import { Queue, type JobsOptions } from "bullmq";

const DAY = 24 * 60 * 60; // seconds
const MAX_WAIT = 3000; // ms. Shopify waits 5 seconds at most.

/** The same order or refund always gets the same job id, so the queue takes it once. */
export function jobOptions(job: SalesJob): JobsOptions {
  const { externalId } = job.type === "order" ? job.order : job.refund;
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

let queue: Queue<SalesJob> | undefined;

function salesQueue(): Queue<SalesJob> {
  if (queue) return queue;
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("Missing setting: REDIS_URL. See .env.example");
  queue = new Queue<SalesJob>(SALES_QUEUE, { connection: { url, maxRetriesPerRequest: 1 } });
  queue.on("error", (error) => console.error("Queue error:", error.message || error.name));
  return queue;
}

/** Fails when Redis does not answer in time. If the job still arrives later, its id prevents a double. */
export async function addSale(job: SalesJob): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Redis does not answer")), MAX_WAIT);
  });
  try {
    await Promise.race([salesQueue().add(job.type, job, jobOptions(job)), tooLate]);
  } finally {
    clearTimeout(timer);
  }
}
