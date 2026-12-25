import "server-only";
import { settings } from "../../config/settings.ts";
import type { User } from "../auth.ts";
import { db } from "../db.ts";
import { siteUrl } from "../env.ts";
import { NotAllowedError } from "../errors.ts";
import { formatSlot, formatTime } from "../format.ts";
import { whatsAppLink } from "../whatsapp.ts";
import { settleAllDeadlines } from "./deadlines.ts";
import { bookingFrom, listColumns, type BookingListRow } from "./queries.ts";

/** The lists an admin works through. Each one is a condition on `b`. */
const views = {
  waiting: { label: "Waiting for a reply", where: "b.status = 'requested'", order: "b.reply_by" },
  advances: {
    label: "Advances to check",
    where: `b.status = 'advance_marked' and (b.advance_disputed_at is not null
            or b.advance_marked_at <= now() - interval '${settings.booking.flagUnconfirmedAdvanceHours} hours')`,
    order: "b.advance_marked_at",
  },
  outcomes: { label: "Did they happen?", where: "b.status = 'confirmed' and b.ends_at <= now()", order: "b.ends_at" },
  refunds: { label: "Refunds owed", where: "b.refund_status in ('due', 'sent')", order: "b.refund_due_by" },
  open: { label: "Accepted", where: "b.status in ('accepted', 'advance_marked', 'confirmed')", order: "b.starts_at" },
  closed: { label: "Finished", where: "b.closed_at is not null", order: "b.closed_at desc" },
} as const;
export type AdminView = keyof typeof views;
export const adminViews = Object.keys(views) as AdminView[];
export const adminViewLabel = (view: AdminView) => views[view].label;

export type AdminBookingRow = BookingListRow & { host_name: string | null; host_phone: string };

export async function listAdminBookings(admin: User, view: AdminView): Promise<AdminBookingRow[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  await settleAllDeadlines();
  const { rows } = await db().query<AdminBookingRow>(
    `select ${listColumns}, h.name as host_name, h.phone as host_phone ${bookingFrom}
      where ${views[view].where} order by ${views[view].order} limit 200`,
  );
  return rows;
}

export async function countAdminBookings(admin: User): Promise<Record<AdminView, number>> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<Record<AdminView, number>>(
    `select ${adminViews.map((view) => `count(*) filter (where ${views[view].where})::int as ${view}`).join(", ")} ${bookingFrom}`,
  );
  return rows[0]!;
}

export type BookingEvent = { event: string; actor_name: string | null; note: string | null; at: Date };

export async function listBookingEvents(admin: User, bookingId: string): Promise<BookingEvent[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<BookingEvent>(
    `select e.event, u.name as actor_name, e.note, e.at from booking_events e left join users u on u.id = e.actor_id
      where e.booking_id = $1 order by e.id`,
    [bookingId],
  );
  return rows;
}

/** Opens WhatsApp with a message to the host, ready to send. */
export function replyReminderLink(row: AdminBookingRow): string {
  const message =
    `Hi ${row.host_name ?? "there"}, a guest asked to book ${row.listing_title} on ${formatSlot(row.starts_at, row.ends_at)}. ` +
    `Please accept or decline by ${formatTime(row.reply_by)}: ${siteUrl()}/bookings/${row.id}`;
  return whatsAppLink(row.host_phone, message);
}

/** Every booking a person made as a guest or took as a host. */
export async function listUserBookings(admin: User, userId: string): Promise<BookingListRow[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<BookingListRow>(
    `select ${listColumns} ${bookingFrom} where b.guest_id = $1 or l.host_id = $1 order by b.starts_at desc limit 100`,
    [userId],
  );
  return rows;
}
