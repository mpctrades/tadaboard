import type { ActionFunctionArgs } from "react-router";
import { receiveFromShopify } from "../shopify-webhook.server.ts";

// Shopify calls this address for each cancelled order.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => receiveFromShopify(request, "cancel");
