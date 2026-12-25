import "server-only";
import type { User } from "../auth.ts";
import { db } from "../db.ts";
import { isId } from "../notes.ts";
import { addDays, indiaDate, indiaTime } from "../india-time.ts";
import type { ListingCard } from "../listings/queries.ts";
import type { ListingType } from "../listings/schema.ts";
import { areas } from "../../config/areas.ts";
import { settleAllDeadlines } from "./deadlines.ts";
import { busyTimes } from "./manage.ts";
import type { PricedCharge } from "./rules.ts";
import { refundIsOpen, type BookingStatus, type RefundStatus } from "./status.ts";

export type Role = "guest" | "host" | "admin";

type BookingRow = {
  id: string;
  listing_id: string;
  listing_title: string;
  type: ListingType;
  area: string;
  is_demo: boolean;
  status: BookingStatus;
  starts_at: Date;
  ends_at: Date;
  people: number;
  purpose: string;
  hours: number;
  hourly_price_inr: number;
  charges: PricedCharge[];
  total_inr: number;
  advance_inr: number;
  security_deposit_inr: number;
  overtime_price_inr: number;
  requested_at: Date;
  reply_by: Date;
  accepted_at: Date | null;
  pay_by: Date | null;
  closed_at: Date | null;
  close_note: string | null;
  advance_marked_at: Date | null;
  payment_reference: string | null;
  advance_disputed_at: Date | null;
  refund_inr: number;
  refund_status: RefundStatus;
  refund_due_by: Date | null;
  refund_sent_at: Date | null;
  refund_reference: string | null;
  refund_received_at: Date | null;
  guest_name: string | null;
  host_name: string | null;
};

type PrivateFields = {
  guest_id: string;
  host_id: string;
  guest_phone: string;
  host_phone: string;
  upi_id: string | null;
  upi_name: string | null;
  address: string | null;
  landmark: string | null;
  pin_code: string | null;
};

export type { BookingRow };

/** What each person may see. A field they may not see is null, never sent and hidden. */
export type BookingView = BookingRow & {
  role: Role;
  payment: { upi_id: string; upi_name: string } | null;
  address: string | null;
  guest_phone: string | null;
  host_phone: string | null;
};

/**
 * The guest gets UPI details from acceptance, and the address only once
 * confirmed. The two sides get each other's number once confirmed, and while a
 * refund is open so they can settle it.
 */
export function privateFieldsFor(role: Role, status: BookingStatus, refund: RefundStatus, row: PrivateFields) {
  const isConfirmed = status === "confirmed" || status === "completed";
  const seesPayment = role !== "guest" || status === "accepted" || status === "advance_marked" || status === "confirmed";
  const seesPhone = isConfirmed || refundIsOpen(refund);
  const seesAddress = role !== "guest" || isConfirmed;
  return {
    payment: seesPayment && row.upi_id && row.upi_name ? { upi_id: row.upi_id, upi_name: row.upi_name } : null,
    address: seesAddress && row.address ? [row.address, row.landmark, row.pin_code].filter(Boolean).join(", ") : null,
    guest_phone: role === "admin" || (role === "host" && seesPhone) ? row.guest_phone : null,
    host_phone: role === "admin" || (role === "guest" && seesPhone) ? row.host_phone : null,
  };
}

const publicColumns = `
  b.id, b.listing_id, l.title as listing_title, l.type, l.area, l.is_demo, b.status, b.starts_at, b.ends_at, b.people,
  b.purpose, b.hours, b.hourly_price_inr, b.charges, b.total_inr, b.advance_inr, b.security_deposit_inr,
  b.overtime_price_inr, b.requested_at, b.reply_by, b.accepted_at, b.pay_by, b.closed_at, b.close_note,
  b.advance_marked_at, b.payment_reference, b.advance_disputed_at, b.refund_inr, b.refund_status, b.refund_due_by,
  b.refund_sent_at, b.refund_reference, b.refund_received_at,
  g.name as guest_name, h.name as host_name`;
export const bookingFrom = `
  from bookings b join listings l on l.id = b.listing_id join users g on g.id = b.guest_id join users h on h.id = l.host_id`;

export async function getBooking(id: string, viewer: User): Promise<BookingView | null> {
  if (!isId(id)) return null;
  await settleAllDeadlines();
  const { rows } = await db().query<BookingRow & PrivateFields>(
    `select ${publicColumns}, b.guest_id, l.host_id, g.phone as guest_phone, h.phone as host_phone, b.upi_id, b.upi_name,
            a.address, a.landmark, a.pin_code
       ${bookingFrom} left join listing_addresses a on a.listing_id = l.id where b.id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  const { guest_id, host_id, guest_phone, host_phone, upi_id, upi_name, address, landmark, pin_code, ...booking } = rows[0];
  const role = guest_id === viewer.id ? "guest" : host_id === viewer.id ? "host" : viewer.is_admin ? "admin" : null;
  if (!role) return null;
  const secrets = { guest_id, host_id, guest_phone, host_phone, upi_id, upi_name, address, landmark, pin_code };
  return { ...booking, role, ...privateFieldsFor(role, booking.status, booking.refund_status, secrets) };
}

export type BookingListRow = Pick<
  BookingRow,
  "id" | "listing_title" | "type" | "area" | "status" | "starts_at" | "ends_at" | "people" | "total_inr" | "advance_inr" | "reply_by" | "pay_by" | "guest_name" | "purpose" | "refund_inr" | "refund_status" | "refund_due_by"
>;
export const listColumns = `
  b.id, l.title as listing_title, l.type, l.area, b.status, b.starts_at, b.ends_at, b.people, b.total_inr, b.advance_inr,
  b.reply_by, b.pay_by, g.name as guest_name, b.purpose, b.refund_inr, b.refund_status, b.refund_due_by`;

export async function listGuestBookings(guest: User): Promise<BookingListRow[]> {
  await settleAllDeadlines();
  const { rows } = await db().query<BookingListRow>(`select ${listColumns} ${bookingFrom} where b.guest_id = $1 order by b.starts_at desc limit 200`, [guest.id]);
  return rows;
}

export async function listHostBookings(host: User): Promise<BookingListRow[]> {
  await settleAllDeadlines();
  const { rows } = await db().query<BookingListRow>(
    `select ${listColumns} ${bookingFrom} where l.host_id = $1
      order by b.status = 'requested' desc, case when b.status = 'requested' then b.reply_by end, b.starts_at desc limit 200`,
    [host.id],
  );
  return rows;
}

export type CalendarEntry = {
  id: string;
  from: Date;
  to: Date;
  note: string | null;
  booking_id: string | null;
  ends_at: Date | null;
  guest_name: string | null;
  status: BookingStatus | null;
};

/** One week of holds on a listing, for its host. */
export async function getCalendar(host: User, listingId: string, firstDay: string): Promise<CalendarEntry[] | null> {
  if (!isId(listingId)) return null;
  await settleAllDeadlines();
  const owned = await db().query("select 1 from listings where id = $1 and host_id = $2", [listingId, host.id]);
  if (!owned.rowCount) return null;
  const { rows } = await db().query<CalendarEntry>(
    `select o.id, lower(o.during) as from, upper(o.during) as to, o.note, o.booking_id, b.ends_at, b.status, g.name as guest_name
       from listing_holds o left join bookings b on b.id = o.booking_id left join users g on g.id = b.guest_id
      where o.listing_id = $1 and o.during && tstzrange($2, $3) order by lower(o.during)`,
    [listingId, indiaTime(firstDay, 0), indiaTime(addDays(firstDay, 7), 0)],
  );
  return rows;
}

/** Taken times for the booking form. Says when, never who or why. */
export async function getBusyTimes(listingId: string) {
  if (!isId(listingId)) return [];
  await settleAllDeadlines();
  return busyTimes(db(), listingId);
}

/** Other live spaces of the same type that are open and free for the same slot. */
export async function similarSpaces(booking: Pick<BookingRow, "listing_id" | "type" | "area" | "starts_at" | "ends_at" | "people" | "hourly_price_inr">): Promise<ListingCard[]> {
  const city = areas.find((area) => area.slug === booking.area)?.city;
  const date = indiaDate(booking.starts_at);
  const midnight = indiaTime(date, 0).getTime();
  const minutes = (time: Date) => (time.getTime() - midnight) / 60_000;
  const { rows } = await db().query<ListingCard>(
    `select l.id, l.type, l.is_demo, l.title, l.area, l.hourly_price_inr, l.minimum_hours, l.max_people, l.visited_on,
            (select p.id from listing_photos p where p.listing_id = l.id order by p.position limit 1) as photo_id
       from listings l join users h on h.id = l.host_id and h.status = 'active'
       join listing_hours o on o.listing_id = l.id
        and o.weekday = $5 and o.opens_min <= $6 and o.closes_min >= $7
      where l.status = 'live' and l.type = $1 and l.id <> $2 and l.max_people >= $8 and l.minimum_hours <= $9
        and not exists (select 1 from listing_holds t where t.listing_id = l.id and t.during && tstzrange($3, $4))
      order by l.area = $10 desc, l.area = any($11) desc, abs(l.hourly_price_inr - $12), l.id limit 3`,
    [
      booking.type, booking.listing_id, booking.starts_at, booking.ends_at, new Date(`${date}T00:00:00Z`).getUTCDay(),
      minutes(booking.starts_at), minutes(booking.ends_at), booking.people,
      (booking.ends_at.getTime() - booking.starts_at.getTime()) / 3_600_000, booking.area,
      areas.filter((area) => area.city === city).map((area) => area.slug), booking.hourly_price_inr,
    ],
  );
  return rows;
}

export type HostWork = { listings: number; waiting: number; advances: number; refunds: number };

export async function countHostWork(host: User): Promise<HostWork> {
  const { rows } = await db().query<HostWork>(
    `select (select count(*)::int from listings where host_id = $1 and status <> 'removed') as listings,
            (select count(*)::int from bookings b join listings l on l.id = b.listing_id
              where l.host_id = $1 and b.status = 'requested' and b.reply_by > now()) as waiting,
            (select count(*)::int from bookings b join listings l on l.id = b.listing_id
              where l.host_id = $1 and b.status = 'advance_marked' and b.advance_disputed_at is null) as advances,
            (select count(*)::int from bookings b join listings l on l.id = b.listing_id
              where l.host_id = $1 and b.refund_status = 'due') as refunds`,
    [host.id],
  );
  return rows[0]!;
}
