import { db } from "../src/lib/db.ts";
import { migrate } from "../src/lib/migrate.ts";

const applied = await migrate();
console.log(applied.length ? `Applied ${applied.join(", ")}` : "Database is up to date");
await db().end();
