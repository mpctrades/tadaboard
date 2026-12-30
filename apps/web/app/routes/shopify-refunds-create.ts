import type { ActionFunctionArgs } from "react-router";
import { receiveFromShopify } from "../shopify-webhook.server.ts";

// Shopify calls this address for each refund.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => receiveFromShopify(request, "refund");
