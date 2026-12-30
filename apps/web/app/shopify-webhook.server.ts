import { isFromShopify, parseShopifyJson, readShopifyOrder, readShopifyRefund } from "@tadaboard/connectors";
import type { SalesJob } from "@tadaboard/shared";
import { addSale } from "./sales-queue.server.ts";

const answer = (status: number) => new Response(null, { status });

function readJob(type: SalesJob["type"], body: string, storeDomain: string | null): SalesJob | null {
  if (!storeDomain || !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(storeDomain)) {
    throw new Error("Shopify header not valid: X-Shopify-Shop-Domain");
  }
  const payload = parseShopifyJson(body);
  if (type === "order") return { platform: "shopify", storeDomain, type, order: readShopifyOrder(payload) };
  const refund = readShopifyRefund(payload);
  return refund && { platform: "shopify", storeDomain, type, refund };
}

/**
 * Checks a message from Shopify, puts it in the queue and answers at once.
 * Shopify sends it again after any answer that is not a 200.
 */
export async function receiveFromShopify(
  request: Request,
  type: SalesJob["type"],
  add: (job: SalesJob) => Promise<void> = addSale,
): Promise<Response> {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!secret) {
    console.error("Missing setting: SHOPIFY_CLIENT_SECRET. See .env.example");
    return answer(500);
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (!isFromShopify(body, request.headers.get("X-Shopify-Hmac-Sha256"), secret)) {
    console.warn(`Shopify ${type} refused: false signature`);
    return answer(401);
  }

  let job: SalesJob | null;
  try {
    job = readJob(type, body.toString("utf8"), request.headers.get("X-Shopify-Shop-Domain"));
  } catch (error) {
    // A JSON error can quote the body, which may hold customer data: do not log it.
    const reason = error instanceof SyntaxError ? "not JSON" : (error as Error).message;
    console.error(`Shopify ${type} not readable:`, reason);
    return answer(422);
  }
  if (!job) return answer(200); // No money goes back: nothing to do.

  try {
    await add(job);
  } catch (error) {
    console.error(`Shopify ${type} not queued:`, (error as Error).message);
    return answer(503);
  }
  return answer(200);
}
