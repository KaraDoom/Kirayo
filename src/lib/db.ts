import "server-only";
import pg from "pg";
import { databaseUrl } from "./env.ts";

// Keep calendar dates as "YYYY-MM-DD" instead of a Date in the server's zone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export type Db = pg.Pool | pg.PoolClient;

// Next.js reloads modules in development. One pool must survive that.
const store = globalThis as unknown as { kirayoPool?: pg.Pool };

export function db(): pg.Pool {
  if (!store.kirayoPool) {
    const connectionString = databaseUrl();
    if (!connectionString) throw new Error("DATABASE_URL is required");
    store.kirayoPool = new pg.Pool({ connectionString, max: 10 });
    store.kirayoPool.on("error", (error) => console.error("Idle database connection failed", error));
  }
  return store.kirayoPool;
}

export async function transaction<T>(run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  let broken: Error | undefined;
  try {
    await client.query("begin");
    const result = await run(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch((rollbackError: Error) => {
      broken = rollbackError;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}
