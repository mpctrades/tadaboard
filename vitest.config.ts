import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// The tests of the sales engine need PostgreSQL: ./start.sh or npm run db:up starts it.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({ test: { include: ["{apps,packages}/*/**/*.test.ts"] } });
