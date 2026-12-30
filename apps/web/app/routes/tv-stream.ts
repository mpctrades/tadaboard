import type { LoaderFunctionArgs } from "react-router";
import { streamToScreen } from "../tv-stream.server.ts";

// Each TV keeps this address open. Its token is in the header, never in the address.
export const loader = ({ request }: Pick<LoaderFunctionArgs, "request">) => streamToScreen(request);
