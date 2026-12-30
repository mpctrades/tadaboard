// The TV screen: pairs once, then plays the live stream of its account for ever.
import { playDemo } from "./demo.ts";
import { pair } from "./pairing.ts";
import { clearScreen, show, showCode, showNote } from "./screen.ts";
import { playStream } from "./stream.ts";

const TOKEN = "screenToken";

if (new URLSearchParams(location.search).has("demo")) await playDemo();

for (;;) {
  let token = localStorage.getItem(TOKEN);
  if (!token) {
    token = await pair(showCode);
    localStorage.setItem(TOKEN, token);
  }
  await playStream(token, {
    onMessage: show,
    onConnection: (connected) => showNote(connected ? "" : "Reconnecting…"),
  });
  // This screen was removed: forget the token, and show a new code.
  localStorage.removeItem(TOKEN);
  clearScreen();
  showNote("Connecting…");
}
