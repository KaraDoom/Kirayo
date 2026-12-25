import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, afterEach, before, beforeEach, test } from "node:test";
import {
  addLiveListing, addUser, closeDatabase, confirmedBooking, requestSlot, resetDatabase, SECRET_ADDRESS, SECRET_UPI, startIn,
} from "./helpers.ts";
import type { User } from "../src/lib/auth.ts";
import { acceptBooking, declineBooking } from "../src/lib/bookings/manage.ts";
import { cancelAsGuest, confirmAdvance, markAdvancePaid, markRefundReceived, markRefundSent, reportAdvanceMissing } from "../src/lib/bookings/steps.ts";
import { db, transaction } from "../src/lib/db.ts";
import { deliverEmails, listEmails, queueEmail } from "../src/lib/email/outbox.ts";
import { env } from "../src/lib/env.ts";
import { isJobKey, runScheduledWork } from "../src/lib/jobs.ts";

before(resetDatabase);
after(closeDatabase);

let host: User;
let admin: User;
let guest: User;
let listing: string;
beforeEach(async () => {
  await db().query("truncate users cascade");
  [host, admin, guest] = (await Promise.all([addUser(), addUser({ admin: true }), addUser()])) as [User, User, User];
  for (const [person, email] of [[host, "host@kirayo.test"], [admin, "admin@kirayo.test"], [guest, "guest@kirayo.test"]] as const) {
    await db().query("update users set email = $2 where id = $1", [person.id, email]);
  }
  listing = await addLiveListing(host, admin);
  await db().query("delete from emails");
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  Object.assign(env(), { EMAIL_PROVIDER: undefined });
});
function useResend(answer: () => Response) {
  const sent: { headers: Record<string, string>; body: { to: string; from: string; subject: string; text: string } }[] = [];
  Object.assign(env(), { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "key", EMAIL_FROM: "Kirayo <hello@kirayo.test>" });
  globalThis.fetch = (async (_: string, init: RequestInit) => {
    sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
    return answer();
  }) as typeof fetch;
  return sent;
}
/** Empties the outbox and says who was written to. */
const written = async () => (await db().query("delete from emails returning to_address, body")).rows as { to_address: string; body: string }[];
const names = (emails: { to_address: string }[]) => emails.map((email) => email.to_address.split("@")[0]).sort();

test("every booking step writes to the right people, with no private details", async () => {
  const all: { body: string }[] = [];
  const step = async (run: Promise<unknown>, ...expected: string[]) => {
    const result = await run;
    const emails = await written();
    all.push(...emails);
    assert.deepEqual(names(emails), expected.sort());
    return result as string;
  };
  const id = await step(requestSlot(guest, listing), "guest", "host");
  await step(acceptBooking(host, id, true), "guest");
  await step(markAdvancePaid(guest, id, "UTR12345"), "host");
  await step(reportAdvanceMissing(host, id), "guest", "admin");
  await step(confirmAdvance(host, id), "guest", "host");
  await step(cancelAsGuest(guest, id, 720), "guest", "host", "guest", "host");
  await step(markRefundSent(host, id, ""), "guest");
  await step(markRefundReceived(guest, id), "host");
  await step(declineBooking(host, await requestSlot(guest, listing)), "guest", "guest", "host");
  for (const { body } of all) {
    for (const secret of [SECRET_ADDRESS, SECRET_UPI, host.phone, guest.phone, "UTR12345"]) assert.ok(!body.includes(secret), body);
    assert.match(body, /\/bookings\/[0-9a-f-]{36}/);
    assert.doesNotMatch(body, /null|undefined|secure payment|money-back/i);
  }
});

test("a step that fails writes to nobody", async () => {
  const id = await requestSlot(guest, listing);
  await written();
  await assert.rejects(acceptBooking(host, id, false));
  await assert.rejects(transaction(async (client) => {
    await queueEmail(client, { userId: guest.id }, { subject: "Never", text: "Never", path: "/" });
    throw new Error("undone");
  }));
  assert.deepEqual(await written(), []);
});

test("scheduled work closes overdue requests and asks once whether a booking happened", async () => {
  const late = await requestSlot(guest, listing, { start: 0 });
  const over = await confirmedBooking(host, guest, listing);
  await startIn(over, -3);
  await written();
  await db().query("update bookings set reply_by = now() where id = $1", [late]);
  await Promise.all([runScheduledWork(), runScheduledWork()]);
  await runScheduledWork();
  const { emails } = await listEmails(admin);
  assert.deepEqual(emails.map((email) => email.subject).sort(), [
    "Did your booking at Test space happen?", "No reply from Test space", "You missed a request for Test space",
  ]);
});

test("admins hear once about an advance that isn't confirmed after 12 hours", async () => {
  const id = await requestSlot(guest, listing);
  await acceptBooking(host, id, true);
  await markAdvancePaid(guest, id, "");
  await written();
  await runScheduledWork();
  assert.deepEqual((await listEmails(admin)).emails, []);
  await db().query("update bookings set advance_marked_at = now() - interval '12 hours'");
  await runScheduledWork();
  await runScheduledWork();
  assert.deepEqual(names((await listEmails(admin)).emails), ["admin"]);
});

test("without an email account, emails are saved and nothing is sent", async () => {
  globalThis.fetch = () => assert.fail("nothing may be sent");
  await requestSlot(guest, listing);
  await deliverEmails();
  const { onlySaves, emails } = await listEmails(admin);
  assert.equal(onlySaves, true);
  assert.deepEqual(emails.map((email) => email.status), ["saved", "saved"]);
  await assert.rejects(listEmails(host), /don't have access/);
});

test("each email is sent once, even when two runs overlap", async () => {
  const sent = useResend(() => Response.json({ id: "1" }));
  await requestSlot(guest, listing);
  await db().query("update users set email = 'demo@example.com' where id = $1", [host.id]);
  await db().query("update emails set to_address = 'demo@example.com' where user_id = $1", [host.id]);
  await Promise.all([deliverEmails(), deliverEmails(), deliverEmails()]);
  assert.deepEqual(sent.map((email) => email.body.to), ["guest@kirayo.test"], "example.com is never written to");
  assert.equal(sent[0]!.body.from, "Kirayo <hello@kirayo.test>");
  assert.match(sent[0]!.headers["Idempotency-Key"]!, /^[0-9a-f-]{36}$/);
});

test("a failed send is tried again later, and a refused email isn't", async () => {
  let answer = () => new Response("busy", { status: 503 });
  const sent = useResend(() => answer());
  const quiet = console.error;
  console.error = () => {};
  try {
    await requestSlot(guest, listing);
    await deliverEmails();
    await deliverEmails();
    assert.equal(sent.length, 2, "not again straight away");
    const rows = async () => (await db().query("select status, attempts from emails")).rows;
    assert.deepEqual(await rows(), [{ status: "queued", attempts: 1 }, { status: "queued", attempts: 1 }]);
    await db().query("update emails set next_try_at = now()");
    answer = () => new Response("bad address", { status: 422 });
    await deliverEmails();
    assert.deepEqual(await rows(), [{ status: "failed", attempts: 2 }, { status: "failed", attempts: 2 }]);
    assert.equal(new Set(sent.map((email) => email.headers["Idempotency-Key"])).size, 2, "a retry keeps its id");
  } finally {
    console.error = quiet;
  }
});

test("the scheduled call needs its key", () => {
  assert.equal(isJobKey(""), false);
  assert.equal(isJobKey(process.env.APP_SECRET!), false);
  // The same steps as netlify/functions/deadlines.mts.
  assert.equal(isJobKey(createHmac("sha256", process.env.APP_SECRET!).update("kirayo-jobs").digest("hex")), true);
  // Vercel sends CRON_SECRET as it is.
  assert.equal(isJobKey("test-cron-secret-1"), true);
  assert.equal(isJobKey("test-cron-secret-2"), false);
});
