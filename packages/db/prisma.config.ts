import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

// Prisma 7 does not read .env by itself. Settings that already exist win over the file.
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: "prisma/schema.prisma",
  // Empty is fine for checks such as `prisma validate`, which do not connect.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
