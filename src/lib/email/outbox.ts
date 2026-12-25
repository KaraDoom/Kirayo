import "server-only";
import type { User } from "../auth.ts";
import { db, type Db } from "../db.ts";
import { env, siteUrl } from "../env.ts";
import { NotAllowedError } from "../errors.ts";
import { emailProvider, PermanentEmailError } from "./index.ts";

const MAX_ATTEMPTS = 6;

export type Message = {
  subject: string;
  /** Plain sentences. Never an address, UPI details or a phone number: the page shows those to the right person. */
  text: string;
  path: string;
  /** With this, the same person gets the email only once. */
  onceKey?: string;
};

/** Saves an email for each person who has an address. Use the client of the transaction it belongs to. */
export async function queueEmail(client: Db, to: { userId: string } | "admins", message: Message): Promise<void> {
  await client.query(
    `insert into emails (user_id, to_address, subject, body, once_key)
     select u.id, u.email, $2, 'Hi ' || split_part(coalesce(u.name, 'there'), ' ', 1) || $3, $4 || ':' || u.id
       from users u where u.email is not null and case when $1::uuid is null then u.is_admin else u.id = $1 end
     on conflict (once_key) do nothing`,
    [
      to === "admins" ? null : to.userId, message.subject.replace(/\s+/g, " "),
      `,\n\n${message.text}\n\n${siteUrl()}${message.path}\n\nKirayo`, message.onceKey ?? null,
    ],
  );
}

/** Sends what is waiting. Safe to run at any time and from several places at once. */
export async function deliverEmails(limit = 20): Promise<void> {
  const provider = emailProvider();
  // Moving next_try_at first means nobody else picks up the same email, even after a crash.
  const { rows } = await db().query<{ id: string; to: string; subject: string; text: string; attempts: number }>(
    `update emails set attempts = attempts + 1, next_try_at = now() + make_interval(mins => (5 * power(3, attempts))::int)
      where id in (select id from emails where status = 'queued' and next_try_at <= now() order by created_at limit $1 for update skip locked)
      returning id, to_address as to, subject, body as text, attempts`,
    [limit],
  );
  const finish = (id: string, status: string, error: string | null) =>
    db().query("update emails set status = $2, last_error = $3, done_at = case when $2 <> 'queued' then now() end where id = $1", [id, status, error]);
  await Promise.all(
    rows.map(async ({ attempts, ...email }) => {
      // example.com is reserved, so demo accounts never reach a real inbox.
      if (provider.onlySaves || /@example\.(com|org|net)$/i.test(email.to)) return void (await finish(email.id, "saved", null));
      try {
        await provider.send(email);
        await finish(email.id, "sent", null);
      } catch (error) {
        console.error("Sending an email failed", email.id, error);
        const givesUp = error instanceof PermanentEmailError || attempts >= MAX_ATTEMPTS;
        await finish(email.id, givesUp ? "failed" : "queued", String((error as Error).message).slice(0, 500));
      }
    }),
  );
}

export type SavedEmail = { id: string; to_address: string; subject: string; body: string; status: string; last_error: string | null; created_at: Date };

export async function listEmails(admin: User): Promise<{ onlySaves: boolean; emails: SavedEmail[] }> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<SavedEmail>(
    "select id, to_address, subject, body, status, last_error, created_at from emails order by created_at desc limit 100",
  );
  return { onlySaves: (env().EMAIL_PROVIDER ?? "test") === "test", emails: rows };
}
