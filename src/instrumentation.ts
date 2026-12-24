export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkEnvOrExit } = await import("./lib/startup.ts");
    checkEnvOrExit();
  }
}
