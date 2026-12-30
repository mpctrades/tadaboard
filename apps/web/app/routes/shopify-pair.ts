import type { ActionFunctionArgs } from "react-router";
import { acceptCode } from "../pairing.server.ts";

// Called by the page inside Shopify when the merchant types the code of a TV.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => acceptCode(request);
