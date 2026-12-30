import type { ActionFunctionArgs } from "react-router";
import { receiveUninstall } from "../shopify-webhook.server.ts";

// Shopify calls this address when a merchant removes the app.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => receiveUninstall(request);
