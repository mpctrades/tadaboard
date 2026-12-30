import { startPairing } from "../pairing.server.ts";

// A TV with no token asks for a code to show.
export const action = () => startPairing();
