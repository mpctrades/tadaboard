import { expect, test } from "vitest";
import { readConfig } from "./config.ts";

test("reads the settings, and names the one that is missing", () => {
  const env = { DATABASE_URL: "postgresql://db", REDIS_URL: "redis://cache" };
  expect(readConfig(env)).toEqual({ databaseUrl: "postgresql://db", redisUrl: "redis://cache" });
  expect(() => readConfig({ ...env, REDIS_URL: "" })).toThrow("REDIS_URL");
});
