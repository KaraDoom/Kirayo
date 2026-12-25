import "server-only";
import { readEnv } from "./env.ts";

/** Next.js can keep serving after a failed startup hook, so this ends the process itself. */
export function checkEnvOrExit() {
  try {
    readEnv();
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
