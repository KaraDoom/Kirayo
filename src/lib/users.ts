import "server-only";
import type { User } from "./auth.ts";
import { recordEvent } from "./bookings/deadlines.ts";
import { declineWaiting } from "./bookings/manage.ts";
import { db, transaction } from "./db.ts";
import { queueEmail } from "./email/outbox.ts";
import { NotAllowedError, UserError } from "./errors.ts";
import type { ListingStatus } from "./listings/schema.ts";
import { cleanNote, isId } from "./notes.ts";

/** What admins can see and do about people. */

export type UserStatus = "active" | "paused" | "removed";
export type UserAction = "warn" | "pause" | "remove" | "restore";
const statusAfter: Partial<Record<UserAction, UserStatus>> = { pause: "paused", remove: "removed", restore: "active" };

export type UserRow = {
  id: string;
  name: string | null;
  phone: string;
  email: string | null;
  status: UserStatus;
  is_admin: boolean;
  created_at: Date;
  listings: number;
  bookings: number;
  warnings: number;
};

const columns = `u.id, u.name, u.phone, u.email, u.status, u.is_admin, u.created_at,
  (select count(*)::int from listings l where l.host_id = u.id) as listings,
  (select count(*)::int from bookings b where b.guest_id = u.id) as bookings,
  (select count(*)::int from user_actions a where a.user_id = u.id and a.action = 'warn') as warnings`;

export async function listUsers(admin: User, search: string): Promise<UserRow[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  const digits = search.replace(/\D/g, "");
  const { rows } = await db().query<UserRow>(
    `select ${columns} from users u
      where $1 = '' or strpos(lower(coalesce(u.name, '')), lower($1)) > 0 or strpos(lower(coalesce(u.email, '')), lower($1)) > 0
         or ($2 <> '' and strpos(u.phone, $2) > 0)
      order by u.created_at desc limit 100`,
    [search.trim(), digits],
  );
  return rows;
}

export type UserDetail = UserRow & {
  actions: { action: UserAction; note: string; admin_name: string | null; at: Date }[];
  spaces: { id: string; title: string; status: ListingStatus }[];
};

export async function getUserDetail(admin: User, userId: string): Promise<UserDetail | null> {
  if (!admin.is_admin) throw new NotAllowedError();
  if (!isId(userId)) return null;
  const { rows } = await db().query<UserRow>(`select ${columns} from users u where u.id = $1`, [userId]);
  if (!rows[0]) return null;
  const actions = await db().query(
    "select a.action, a.note, a.at, u.name as admin_name from user_actions a join users u on u.id = a.admin_id where a.user_id = $1 order by a.id desc",
    [userId],
  );
  const spaces = await db().query("select id, title, status from listings where host_id = $1 order by created_at desc", [userId]);
  return { ...rows[0], actions: actions.rows, spaces: spaces.rows };
}

export async function actOnUser(admin: User, userId: string, action: UserAction, note: string): Promise<void> {
  if (!admin.is_admin || !isId(userId)) throw new NotAllowedError();
  if (!["warn", "pause", "remove", "restore"].includes(action)) throw new UserError("Choose what to do.");
  const text = cleanNote(note, "Say why");
  await transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext('booking-guest:' || $1))", [userId]);
    const { rows } = await client.query<{ is_admin: boolean; status: UserStatus }>("select is_admin, status from users where id = $1 for update", [userId]);
    const target = rows[0];
    if (!target) throw new NotAllowedError();
    if (target.is_admin) throw new UserError("Admins can't be warned, paused or removed here.");
    const status = statusAfter[action];
    if (status === target.status) throw new UserError(`This account is already ${status}.`);
    await client.query("insert into user_actions (user_id, action, note, admin_id) values ($1, $2, $3, $4)", [userId, action, text, admin.id]);
    if (action === "warn") {
      await queueEmail(client, { userId }, { subject: "A warning from Kirayo", text, path: "/account" });
    }
    if (!status) return;
    await client.query("update users set status = $2 where id = $1", [userId, status]);
    if (status === "active") return;

    await client.query("delete from sessions where user_id = $1", [userId]);
    // Accepted bookings stay, because money may have moved. An admin settles those.
    const listings = await client.query<{ id: string; is_host: boolean }>(
      `select l.id, l.host_id = $1 as is_host from listings l
        where l.host_id = $1 or exists (select 1 from bookings b where b.listing_id = l.id and b.guest_id = $1 and b.status = 'requested')
        order by l.id for update`,
      [userId],
    );
    for (const listing of listings.rows) {
      if (listing.is_host) await declineWaiting(client, listing.id, null, "This space isn't taking bookings right now.", admin);
    }
    const withdrawn = await client.query<{ id: string }>(
      "update bookings set status = 'withdrawn', closed_at = clock_timestamp() where guest_id = $1 and status = 'requested' returning id",
      [userId],
    );
    for (const booking of withdrawn.rows) await recordEvent(client, booking.id, "withdrawn", admin.id);
  });
}

/** Shown to the person on their account page. */
export async function listWarnings(user: User): Promise<{ note: string; at: Date }[]> {
  const { rows } = await db().query("select note, at from user_actions where user_id = $1 and action = 'warn' order by id desc", [user.id]);
  return rows;
}
