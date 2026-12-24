import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1, "is required"),
  APP_SECRET: z.string().min(32, "must be at least 32 characters"),
  SMS_PROVIDER: z.enum(["test"], "must name a provider in src/lib/sms"),
  ADMIN_PHONE: z
    .string()
    .regex(/^\+91[6-9]\d{9}$/, "must look like +919800000000")
    .or(z.literal(""))
    .optional(),
  NODE_ENV: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** Throws with every problem named, so the app never starts half configured. */
export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  const problems = parsed.success
    ? []
    : parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`);
  if (source.NODE_ENV === "production" && source.SMS_PROVIDER === "test") {
    problems.push("SMS_PROVIDER is the test provider, which shows sign-in codes on screen. It can't run in production");
  }
  if (!parsed.success || problems.length > 0) {
    throw new Error(`Kirayo can't start:\n- ${problems.join("\n- ")}`);
  }
  return parsed.data;
}

let cached: Env | undefined;
export const env = () => (cached ??= readEnv());
