import type { ActionFunctionArgs } from "react-router";
import { pairingStatus } from "../pairing.server.ts";

// The TV asks if its code was accepted, and collects its token.
export const action = ({ request }: Pick<ActionFunctionArgs, "request">) => pairingStatus(request);
