import { expect, test } from "vitest";
import { readConfig } from "./config.ts";

test("reads the settings, and names the one that is missing", () => {
  const env = { DATABASE_URL: "postgresql://db", REDIS_URL: "redis://cache" };
  expect(readConfig(env)).toEqual({ databaseUrl: "postgresql://db", redisUrl: "redis://cache", countTestOrders: false });
  expect(() => readConfig({ ...env, REDIS_URL: "" })).toThrow("REDIS_URL");
  expect(readConfig({ ...env, COUNT_TEST_ORDERS: "true" }).countTestOrders).toBe(true);
  expect(() => readConfig({ ...env, COUNT_TEST_ORDERS: "true", NODE_ENV: "production" })).toThrow("production");
});
