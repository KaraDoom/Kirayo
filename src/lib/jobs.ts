import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { queueTimedEmails } from "./bookings/emails.ts";
import { settleAllDeadlines } from "./bookings/deadlines.ts";
import { db, transaction } from "./db.ts";
import { deliverEmails } from "./email/outbox.ts";
import { env } from "./env.ts";
import { addFeesDue } from "./fees.ts";

/**
 * The scheduled call proves itself with a key. On Netlify it is made from
 * APP_SECRET, so there is no extra secret to set. Vercel sends CRON_SECRET.
 */
export function isJobKey(given: string): boolean {
  const digest = (value: string) => createHmac("sha256", env().APP_SECRET).update(value).digest();
  const matches = (key: string) => timingSafeEqual(digest(given), digest(key));
  const { CRON_SECRET } = env();
  return matches(digest("kirayo-jobs").toString("hex")) || (!!CRON_SECRET && matches(CRON_SECRET));
}

/**
 * Runs on a schedule. Every rule still holds if this is late or never runs,
 * because deadlines are also settled whenever a booking is read or changed. It
 * keeps emails on time.
 */
export async function runScheduledWork(): Promise<void> {
  await settleAllDeadlines();
  await transaction(queueTimedEmails);
  await addFeesDue();
  await db().query("delete from otp_codes where created_at < now() - interval '1 day'");
  await db().query("delete from sessions where expires_at < now()");
  await db().query("delete from emails where status in ('sent', 'saved') and created_at < now() - interval '90 days' and once_key is null");
  await deliverEmails(50);
}
