export type Config = { databaseUrl: string; redisUrl: string; countTestOrders: boolean };

/** Reads the settings a server needs, and stops early if one is missing. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Missing setting: ${name}. See .env.example`);
    return value;
  };
  const countTestOrders = env.COUNT_TEST_ORDERS === "true";
  if (countTestOrders && env.NODE_ENV === "production") {
    throw new Error("COUNT_TEST_ORDERS must be off in production");
  }
  return { databaseUrl: need("DATABASE_URL"), redisUrl: need("REDIS_URL"), countTestOrders };
}
