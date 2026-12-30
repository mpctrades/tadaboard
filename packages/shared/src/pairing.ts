// The routes used by a screen: page 5 of the war plan.
// GET /api/tv/stream sends ScreenMessage, with the screen token in the header.
// Never put the token in the address.

/** Answer of POST /api/tv/pair. The code has 6 characters and is valid 10 minutes. */
export type PairResponse = { code: string; secret: string };

/** Body of POST /api/tv/pair/status. */
export type PairStatusRequest = { secret: string };

/** Answer of POST /api/tv/pair/status. With 404, the code is over: ask for a new one. */
export type PairStatusResponse = { status: "waiting" } | { status: "accepted"; token: string };
