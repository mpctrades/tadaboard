import type { ActionFunctionArgs } from "react-router";
import { readSummary } from "../shopify-summary.server.ts";

// Called by the page inside Shopify: shopify-app.ts.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => readSummary(request);
