import { Socket } from "node:net";
import { readConfig } from "@tadaboard/shared";

// Skeleton only: checks that PostgreSQL and Redis can be reached, then waits.
// The queue and the sales engine arrive in sprint 1.
function canReach(address: string, defaultPort: number): Promise<boolean> {
  const { hostname, port } = new URL(address);
  return new Promise((resolve) => {
    const socket = new Socket();
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(3000, () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(Number(port) || defaultPort, hostname, () => finish(true));
  });
}

const config = readConfig(process.env);
const [postgres, redis] = await Promise.all([
  canReach(config.databaseUrl, 5432),
  canReach(config.redisUrl, 6379),
]);
console.log(`PostgreSQL: ${postgres ? "ok" : "NOT REACHABLE"} | Redis: ${redis ? "ok" : "NOT REACHABLE"}`);
if (!postgres || !redis) process.exit(1);
console.log("Worker ready");
setInterval(() => {}, 60_000); // Keeps the process open until the queue exists.
