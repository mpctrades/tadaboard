export type Config = { databaseUrl: string; redisUrl: string };

/** Reads the settings a server needs, and stops early if one is missing. */
export function readConfig(env: Record<string, string | undefined>): Config {
  const need = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`Missing setting: ${name}. See .env.example`);
    return value;
  };
  return { databaseUrl: need("DATABASE_URL"), redisUrl: need("REDIS_URL") };
}
