import "server-only";
import { z } from "zod";
import { parsePhone } from "./format.ts";

type Source = Record<string, string | undefined>;

/** Where links in emails and messages point. Netlify and Vercel each set their own address by themselves. */
export function siteUrl(source: Source = process.env): string {
  const onVercel = source.VERCEL_ENV === "production" ? source.VERCEL_PROJECT_PRODUCTION_URL : source.VERCEL_BRANCH_URL || source.VERCEL_URL;
  return (source.APP_URL || source.URL || (onVercel && `https://${onVercel}`) || "http://localhost:3000").replace(/\/$/, "");
}

/** Netlify Database sets NETLIFY_DB_URL by itself. DATABASE_URL wins when both are set. */
export const databaseUrl = (source: Source = process.env) => source.DATABASE_URL || source.NETLIFY_DB_URL;

const schema = z.object({
  DATABASE_URL: z.string("is required").min(1, "is required"),
  APP_SECRET: z.string("is required").min(32, "must be at least 32 characters"),
  // "test" is for one computer. "private-test" is for a test site online: nobody
  // gets a code without TEST_PASSWORD.
  SMS_PROVIDER: z.enum(["test", "private-test", "msg91"], "must name a provider in src/lib/sms"),
  TEST_PASSWORD: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  // Without one, emails are saved for admins to read and nothing is sent.
  EMAIL_PROVIDER: z.enum(["test", "resend"], "must name a provider in src/lib/email").optional(),
  EMAIL_FROM: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  // Vercel sends this with its scheduled call. Without it, that call is refused.
  CRON_SECRET: z.string().min(16, "must be at least 16 characters").or(z.literal("")).optional(),
  ADMIN_PHONE: z
    .string()
    .transform((value) => (value.trim() ? (parsePhone(value) ?? value) : ""))
    .refine((value) => value === "" || parsePhone(value) !== null, "must be an Indian mobile number, like +919800000000")
    .optional(),
  NODE_ENV: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** Throws with every problem named, so the app never starts half configured. */
export function readEnv(source: Source = process.env): Env {
  const parsed = schema.safeParse({ ...source, DATABASE_URL: databaseUrl(source), EMAIL_PROVIDER: source.EMAIL_PROVIDER || undefined });
  const problems = parsed.success
    ? []
    : parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`);
  if (source.NODE_ENV === "production" && source.SMS_PROVIDER === "test") {
    problems.push("SMS_PROVIDER is the test provider, which shows sign-in codes on screen. It can't run in production");
  }
  const sendsEmail = !!source.EMAIL_PROVIDER && source.EMAIL_PROVIDER !== "test";
  if (source.NODE_ENV === "production" && source.SMS_PROVIDER !== "private-test" && !sendsEmail) {
    problems.push("EMAIL_PROVIDER must be a real provider in production");
  }
  if (source.EMAIL_PROVIDER === "resend") {
    if (!source.RESEND_API_KEY) problems.push("RESEND_API_KEY is required when EMAIL_PROVIDER is resend");
    if (!source.EMAIL_FROM?.includes("@")) problems.push("EMAIL_FROM must be an address like Kirayo <bookings@example.com>");
  }
  if (source.SMS_PROVIDER === "msg91") {
    for (const name of ["MSG91_AUTH_KEY", "MSG91_TEMPLATE_ID"]) {
      if (!source[name]) problems.push(`${name} is required when SMS_PROVIDER is msg91`);
    }
  }
  if (source.SMS_PROVIDER === "private-test" && (source.TEST_PASSWORD ?? "").length < 16) {
    problems.push("TEST_PASSWORD must be at least 16 characters when SMS_PROVIDER is private-test");
  }
  if (!parsed.success || problems.length > 0) {
    throw new Error(`Kirayo can't start:\n- ${problems.join("\n- ")}`);
  }
  return parsed.data;
}

let cached: Env | undefined;
export const env = () => (cached ??= readEnv());
