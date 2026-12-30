import { defineConfig } from "vite";

// The player and the website share one address, so the TV needs no other setting.
// On a Mac, Vite passes the calls of the player to the website.
const proxy = { "/api": process.env.WEB_URL ?? "http://localhost:5173" };

export default defineConfig({ server: { proxy }, preview: { proxy } });
