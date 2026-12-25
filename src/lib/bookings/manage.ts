import "server-only";
import pg, { type PoolClient } from "pg";
import type { User } from "../auth.ts";
import { settings } from "../../config/settings.ts";
import { transaction } from "../db.ts";
import { isId } from "../notes.ts";
import { queueEmail } from "../email/outbox.ts";
import { NotAllowedError, UserError } from "../errors.ts";
import { formatInr, isCalendarDate } from "../format.ts";
import { indiaTime } from "../india-time.ts";
import { aadhaarProblem, type Charge, type Hours, type ListingType } from "../listings/schema.ts";
import { recordEvent, settleDeadlines } from "./deadlines.ts";
import { payDeadline, priceFor, replyDeadline, slotFor, startTimes } from "./rules.ts";
import type { BookingStatus, RefundStatus } from "./status.ts";

export type LockedBooking = {
  id: string;
  listing_id: string;
  guest_id: string;
  host_id: string;
  listing_status: string;
  status: BookingStatus;
  starts_at: Date;
  ends_at: Date;
  held_until: Date;
  advance_inr: number;
  refund_status: RefundStatus;
  refund_inr: number;
};

/**
 * Runs one change to a booking. The listing is locked first, so two people
 * acting at the same moment take turns, and deadlines are settled inside the
 * lock, so an overdue booking can never be accepted or paid.
 */
export async function changeBooking<T>(
  bookingId: string,
  mayAct: (booking: LockedBooking) => boolean,
  run: (client: PoolClient, booking: LockedBooking, now: Date) => Promise<T>,
): Promise<T> {
  if (!isId(bookingId)) throw new NotAllowedError();
  const outcome = await transaction(async (client) => {
    const load = async (lock: string) =>
      (
        await client.query<LockedBooking>(
          `select b.id, b.listing_id, b.guest_id, l.host_id, l.status as listing_status, b.status, b.starts_at,
                  b.ends_at, b.held_until, b.advance_inr, b.refund_status, b.refund_inr
             from bookings b join listings l on l.id = b.listing_id where b.id = $1 ${lock}`,
          [bookingId],
        )
      ).rows[0];
    // Checked before locking, so strangers can't hold up anyone's booking.
    const seen = await load("");
    if (!seen || !mayAct(seen)) throw new NotAllowedError();
    await client.query("select 1 from listings where id = $1 for update", [seen.listing_id]);
    await settleDeadlines(client, seen.listing_id);
    const booking = (await load("for update of b"))!;
    const { rows } = await client.query<{ now: Date }>("select clock_timestamp() as now");
    // A problem is returned, not thrown, until the settled deadlines are saved.
    await client.query("savepoint change");
    try {
      return { value: await run(client, booking, rows[0]!.now) };
    } catch (error) {
      if (!(error instanceof UserError)) throw error;
      await client.query("rollback to savepoint change");
      return { error };
    }
  });
  if ("error" in outcome) throw outcome.error;
  return outcome.value as T;
}

const wrongStatus: Partial<Record<BookingStatus, string>> = {
  expired: "This request ran out of time.",
  released: "The time to pay the advance has passed, so the slot was released.",
  declined: "This request was declined.",
  withdrawn: "The guest withdrew this request.",
};

export function assertStatus(booking: LockedBooking, ...allowed: BookingStatus[]) {
  if (!allowed.includes(booking.status)) {
    throw new UserError(wrongStatus[booking.status] ?? "This booking has already moved on. Reload the page to see where it is.");
  }
}

export async function setStatus(client: PoolClient, booking: LockedBooking, status: BookingStatus, actor: User | null, note?: string | null) {
  const closes = !["requested", "accepted", "advance_marked", "confirmed"].includes(status);
  await client.query(
    `update bookings set status = $2, closed_at = case when $3 then clock_timestamp() end,
            close_note = case when $3 then $4 else close_note end where id = $1`,
    [booking.id, status, closes, note ?? null],
  );
  // A completed booking keeps its time, which has already passed.
  if (closes && status !== "completed") await client.query("delete from listing_holds where booking_id = $1", [booking.id]);
  await recordEvent(client, booking.id, status, actor?.id ?? null, note);
}

const isOverlap = (error: unknown) => error instanceof pg.DatabaseError && error.constraint === "listing_holds_no_overlap";

async function addHold(client: PoolClient, listingId: string, from: Date, to: Date, bookingId: string | null, note: string | null) {
  try {
    await client.query(
      "insert into listing_holds (listing_id, booking_id, during, note) values ($1, $2, tstzrange($3, $4), $5)",
      [listingId, bookingId, from, to, note],
    );
  } catch (error) {
    if (isOverlap(error)) throw new UserError("That time overlaps another booking or a time you blocked.");
    throw error;
  }
}

const slotTaken = "The slot was taken.";

/** Turns away waiting requests: those that overlap a time, or all of them. */
export async function declineWaiting(client: PoolClient, listingId: string, during: { from: Date; to: Date } | null, note: string, actor: User | null) {
  const { rows } = await client.query<{ id: string }>(
    `update bookings set status = 'declined', closed_at = clock_timestamp(), close_note = $4
      where listing_id = $1 and status = 'requested'
        and ($2::timestamptz is null or tstzrange(starts_at, held_until) && tstzrange($2, $3))
      returning id`,
    [listingId, during?.from ?? null, during?.to ?? null, note],
  );
  for (const row of rows) await recordEvent(client, row.id, "declined", actor?.id ?? null, note);
}

/** Takes a listing off the site and turns away everyone still waiting. The listing must be locked. */
export async function pauseListing(client: PoolClient, listingId: string, reason: string, actor: User | null): Promise<void> {
  await client.query("update listings set status = 'paused', updated_at = now() where id = $1", [listingId]);
  await client.query("insert into listing_decisions (listing_id, decision, note, decided_by) values ($1, 'paused', $2, $3)", [
    listingId, reason, actor?.id ?? null,
  ]);
  const { rows } = await client.query<{ host_id: string; title: string }>("select host_id, title from listings where id = $1", [listingId]);
  const { host_id: userId, title } = rows[0]!;
  await queueEmail(client, { userId }, { subject: `${title} is paused`, text: `${reason} Guests can't see it until Kirayo reviews it.`, path: "/host" });
  await queueEmail(client, "admins", { subject: `Review ${title}`, text: `${reason} The listing is paused until you resume it.`, path: `/admin/listings/${listingId}` });
  await declineWaiting(client, listingId, null, "This space isn't taking bookings right now.", actor);
}

export type BookingRequest = {
  date: string;
  /** Minutes after midnight in India. */
  start: number;
  hours: number;
  people: number;
  purpose: string;
  /** Positions of the optional charges the guest picked. */
  extras: number[];
  /** What the guest was shown. The request is refused if the price has changed. */
  expectedTotal: number;
};

export async function requestBooking(guest: User, listingId: string, request: BookingRequest): Promise<string> {
  if (!isId(listingId)) throw new NotAllowedError();
  const purpose = request.purpose.trim();
  if (purpose.length < 3 || purpose.length > 500) throw new UserError("Say what you'll use the space for, in 3 to 500 characters.");
  const problem = aadhaarProblem(purpose);
  if (problem) throw new UserError(problem);
  if (!isCalendarDate(request.date)) throw new UserError("Choose a date.");

  return transaction(async (client) => {
    // The guest is locked first, so the limit on open requests holds across listings.
    await client.query("select pg_advisory_xact_lock(hashtext('booking-guest:' || $1))", [guest.id]);
    const active = await client.query("select 1 from users where id = $1 and status = 'active'", [guest.id]);
    if (!active.rowCount) throw new NotAllowedError();
    const { rows } = await client.query<{
      type: ListingType; status: string; host_id: string; host_status: string; hourly_price_inr: number;
      minimum_hours: number; max_people: number; overtime_price_inr: number; security_deposit_inr: number;
    }>(
      `select l.type, l.status, l.host_id, u.status as host_status, l.hourly_price_inr, l.minimum_hours, l.max_people,
              l.overtime_price_inr, l.security_deposit_inr
         from listings l join users u on u.id = l.host_id where l.id = $1 for update of l`,
      [listingId],
    );
    const listing = rows[0];
    if (!listing || listing.status !== "live" || listing.host_status !== "active") {
      throw new UserError("This space isn't taking bookings right now.");
    }
    if (listing.host_id === guest.id) throw new UserError("You can't book your own space.");
    await settleDeadlines(client, listingId);

    const { hours, people, start } = request;
    if (!Number.isInteger(hours) || hours < listing.minimum_hours || hours > settings.booking.maxHours) {
      throw new UserError(`Book between ${listing.minimum_hours} and ${settings.booking.maxHours} hours.`);
    }
    if (!Number.isInteger(people) || people < 1 || people > listing.max_people) {
      throw new UserError(`This space is for up to ${listing.max_people} people.`);
    }

    const openHours = (await client.query<Hours>("select weekday, opens_min, closes_min from listing_hours where listing_id = $1", [listingId])).rows;
    const charges = (
      await client.query<Charge>("select label, amount_inr, unit, is_required from listing_charges where listing_id = $1 order by position", [listingId])
    ).rows;
    const busy = await busyTimes(client, listingId);
    const now = (await client.query<{ now: Date }>("select clock_timestamp() as now")).rows[0]!.now;
    if (!startTimes({ type: listing.type, hours: openHours }, request.date, hours, busy, now).includes(start)) {
      throw new UserError("That start time isn't free any more. Choose another one.");
    }

    const slot = slotFor(listing.type, indiaTime(request.date, start), hours);
    const price = priceFor({ ...listing, charges }, hours, people, request.extras);
    if (price.total_inr !== request.expectedTotal) {
      throw new UserError(`The host changed the price. It is now ${formatInr(price.total_inr)}. Reload the page to see it in full.`);
    }

    const open = await client.query<{ total: number; same: boolean }>(
      `select count(*)::int as total,
              coalesce(bool_or(listing_id = $2 and tstzrange(starts_at, held_until) && tstzrange($3, $4)), false) as same
         from bookings where guest_id = $1 and status = 'requested' and reply_by > clock_timestamp()`,
      [guest.id, listingId, slot.startsAt, slot.heldUntil],
    );
    if (open.rows[0]!.same) throw new UserError("You've already asked for this time. You'll find it in My bookings.");
    if (open.rows[0]!.total >= settings.booking.maxOpenRequestsPerGuest) {
      throw new UserError(`You can have up to ${settings.booking.maxOpenRequestsPerGuest} requests waiting at once.`);
    }

    const inserted = await client.query<{ id: string }>(
      `insert into bookings (listing_id, guest_id, starts_at, ends_at, held_until, people, purpose, hours, hourly_price_inr,
                             charges, total_inr, advance_inr, security_deposit_inr, overtime_price_inr, reply_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) returning id`,
      [
        listingId, guest.id, slot.startsAt, slot.endsAt, slot.heldUntil, people, purpose, hours, listing.hourly_price_inr,
        JSON.stringify(price.charges), price.total_inr, price.advance_inr, listing.security_deposit_inr,
        listing.overtime_price_inr, replyDeadline(now, slot.startsAt, openHours),
      ],
    );
    const id = inserted.rows[0]!.id;
    await recordEvent(client, id, "requested", guest.id);
    return id;
  });
}

/** Everything already taken on a listing from now on. */
export async function busyTimes(client: { query: PoolClient["query"] }, listingId: string): Promise<{ from: Date; to: Date }[]> {
  const { rows } = await client.query<{ from: Date; to: Date }>(
    `select lower(during) as from, upper(during) as to from listing_holds
      where listing_id = $1 and upper(during) > now() order by lower(during)`,
    [listingId],
  );
  return rows;
}

export const isHost = (user: User) => (booking: LockedBooking) => booking.host_id === user.id;
export const isGuest = (user: User) => (booking: LockedBooking) => booking.guest_id === user.id;

export async function acceptBooking(host: User, bookingId: string, checkedFree: boolean): Promise<void> {
  if (!checkedFree) throw new UserError("Tick that you've checked this slot is free.");
  await changeBooking(bookingId, isHost(host), async (client, booking, now) => {
    assertStatus(booking, "requested");
    if (booking.listing_status !== "live") throw new UserError("Your listing has to be live before you can accept requests for it.");
    await addHold(client, booking.listing_id, booking.starts_at, booking.held_until, booking.id, null);
    const { rowCount } = await client.query(
      `update bookings b set status = 'accepted', accepted_at = $2, pay_by = $3, upi_id = p.upi_id, upi_name = p.upi_name
         from host_payment_details p where b.id = $1 and p.user_id = $4`,
      [booking.id, now, payDeadline(now), booking.host_id],
    );
    if (!rowCount) throw new UserError("Add your UPI details before accepting requests.");
    await recordEvent(client, booking.id, "accepted", host.id);
    await declineWaiting(client, booking.listing_id, { from: booking.starts_at, to: booking.held_until }, slotTaken, host);
  });
}

export async function declineBooking(host: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isHost(host), async (client, booking) => {
    assertStatus(booking, "requested");
    await setStatus(client, booking, "declined", host);
  });
}

export async function withdrawRequest(guest: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isGuest(guest), async (client, booking) => {
    assertStatus(booking, "requested");
    await setStatus(client, booking, "withdrawn", guest);
  });
}

async function lockOwnListing(client: PoolClient, host: User, listingId: string) {
  if (!isId(listingId)) throw new NotAllowedError();
  const { rowCount } = await client.query("select 1 from listings where id = $1 and host_id = $2 for update", [listingId, host.id]);
  if (!rowCount) throw new NotAllowedError();
}

export async function blockTime(host: User, listingId: string, date: string, from: number, to: number, note: string): Promise<void> {
  const valid = [from, to].every((time) => Number.isInteger(time) && time >= 0 && time <= 1440);
  if (!isCalendarDate(date)) throw new UserError("Choose a date.");
  if (!valid || from >= to) throw new UserError("The end has to be after the start.");
  if (note.length > 100) throw new UserError("Keep the note under 100 characters.");
  const [start, end] = [indiaTime(date, from), indiaTime(date, to)];
  if (end <= new Date()) throw new UserError("That time has already passed.");
  await transaction(async (client) => {
    await lockOwnListing(client, host, listingId);
    await settleDeadlines(client, listingId);
    await addHold(client, listingId, start, end, null, note.trim() || null);
    await declineWaiting(client, listingId, { from: start, to: end }, slotTaken, host);
  });
}

export async function unblockTime(host: User, listingId: string, holdId: string): Promise<void> {
  if (!isId(holdId)) throw new NotAllowedError();
  await transaction(async (client) => {
    await lockOwnListing(client, host, listingId);
    // Only times the host blocked. A booking's hold ends with the booking.
    await client.query("delete from listing_holds where id = $1 and listing_id = $2 and booking_id is null", [holdId, listingId]);
  });
}
