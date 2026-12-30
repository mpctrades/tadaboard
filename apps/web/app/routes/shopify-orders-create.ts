import { isFromShopify, readShopifyOrder } from "@tadaboard/connectors";
import type { ActionFunctionArgs } from "react-router";

// Shopify calls this address for each new order, and waits 5 seconds at most.
// Today the order is only logged. The queue arrives with A1-2.
export async function action({ request }: Pick<ActionFunctionArgs, "request">) {
  const secret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!secret) {
    console.error("Missing setting: SHOPIFY_CLIENT_SECRET. See .env.example");
    return new Response(null, { status: 500 });
  }
  const body = Buffer.from(await request.arrayBuffer());
  if (!isFromShopify(body, request.headers.get("X-Shopify-Hmac-Sha256"), secret)) {
    console.warn("Shopify order refused: false signature");
    return new Response(null, { status: 401 });
  }
  try {
    const order = readShopifyOrder(JSON.parse(body.toString("utf8")));
    console.log("Shopify order received", JSON.stringify(order));
  } catch (error) {
    // A JSON error can quote the body, which may hold customer data: do not log it.
    const reason = error instanceof SyntaxError ? "not JSON" : (error as Error).message;
    console.error("Shopify order not readable:", reason);
    // Not a 200, so Shopify sends it again.
    return new Response(null, { status: 422 });
  }
  return new Response();
}
