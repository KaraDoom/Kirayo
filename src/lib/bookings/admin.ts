import "server-only";
import type { User } from "../auth.ts";
import { db } from "../db.ts";
import { siteUrl } from "../env.ts";
import { NotAllowedError } from "../errors.ts";
import { formatSlot, formatTime } from "../format.ts";
import { settleAllDeadlines } from "./deadlines.ts";
import { bookingFrom, listColumns, type BookingListRow } from "./queries.ts";

/** The lists an admin works through. Each one is a condition on `b`. */
const views = {
  waiting: { label: "Waiting for a reply", where: "b.status = 'requested'", order: "b.reply_by" },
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

/** Opens WhatsApp with a message to the host, ready to send. */
export function replyReminderLink(row: AdminBookingRow): string {
  const message =
    `Hi ${row.host_name ?? "there"}, a guest asked to book ${row.listing_title} on ${formatSlot(row.starts_at, row.ends_at)}. ` +
    `Please accept or decline by ${formatTime(row.reply_by)}: ${siteUrl()}/bookings/${row.id}`;
  return `https://wa.me/${row.host_phone.replace("+", "")}?text=${encodeURIComponent(message)}`;
}
