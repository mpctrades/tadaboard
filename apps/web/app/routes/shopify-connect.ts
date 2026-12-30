import type { ActionFunctionArgs } from "react-router";
import { connectShopify } from "../shopify-connect.server.ts";

// Called by the page inside Shopify: shopify-app.ts.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => connectShopify(request);
