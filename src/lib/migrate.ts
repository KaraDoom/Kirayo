import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { transaction } from "./db.ts";

/**
 * Applies each file in migrations/ once, in name order, all in one transaction.
 * Safe to run again, and safe if two deployments run it at the same moment.
 */
export async function migrate(directory = path.resolve("migrations")): Promise<string[]> {
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  return transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext('kirayo-migrations'))");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const { rows } = await client.query<{ name: string }>("select name from schema_migrations");
    const done = new Set(rows.map((row) => row.name));
    const applied: string[] = [];
    for (const file of files) {
      if (done.has(file)) continue;
      await client.query(await readFile(path.join(directory, file), "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      applied.push(file);
    }
    return applied;
  });
}
