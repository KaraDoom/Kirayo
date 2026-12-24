import "server-only";
import type { PoolClient } from "pg";
import { settings } from "../../config/settings.ts";
import type { User } from "../auth.ts";
import { NotAllowedError, UserError } from "../errors.ts";
import { formatInr, formatTime } from "../format.ts";
import { HOUR } from "../india-time.ts";
import { cleanNote } from "../notes.ts";
import { recordEvent } from "./deadlines.ts";
import { assertStatus, changeBooking, isGuest, isHost, pauseListing, setStatus, type LockedBooking } from "./manage.ts";
import { noShowFrom, refundIfGuestCancels } from "./rules.ts";

/** Everything that happens to a booking after the host accepts it. */

export const asAdmin = (user: User) => () => {
  if (!user.is_admin) throw new NotAllowedError();
  return true;
};

function cleanReference(reference: string): string | null {
  const text = reference.replace(/\s/g, "");
  if (text && !/^[A-Za-z0-9/-]{4,40}$/.test(text)) throw new UserError("Enter the reference number as your UPI app shows it, or leave it empty.");
  return text || null;
}

export async function markAdvancePaid(guest: User, bookingId: string, reference: string): Promise<void> {
  const paymentReference = cleanReference(reference);
  await changeBooking(bookingId, isGuest(guest), async (client, booking, now) => {
    assertStatus(booking, "accepted");
    await client.query("update bookings set status = 'advance_marked', advance_marked_at = $2, payment_reference = $3 where id = $1", [
      booking.id, now, paymentReference,
    ]);
    await recordEvent(client, booking.id, "advance_marked", guest.id);
  });
}

async function confirm(client: PoolClient, booking: LockedBooking, now: Date, actor: User, note?: string) {
  assertStatus(booking, "advance_marked");
  await client.query("update bookings set status = 'confirmed', confirmed_at = $2, advance_disputed_at = null where id = $1", [booking.id, now]);
  await recordEvent(client, booking.id, "confirmed", actor.id, note);
}

export const confirmAdvance = (host: User, bookingId: string): Promise<void> =>
  changeBooking(bookingId, isHost(host), (client, booking, now) => confirm(client, booking, now, host));

/** The slot stays held. An admin decides after hearing both sides. */
export async function reportAdvanceMissing(host: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isHost(host), async (client, booking, now) => {
    assertStatus(booking, "advance_marked");
    await client.query("update bookings set advance_disputed_at = coalesce(advance_disputed_at, $2) where id = $1", [booking.id, now]);
    await recordEvent(client, booking.id, "advance_disputed", host.id);
  });
}

export async function adminConfirmAdvance(admin: User, bookingId: string, note: string): Promise<void> {
  await changeBooking(bookingId, asAdmin(admin), (client, booking, now) =>
    confirm(client, booking, now, admin, cleanNote(note, "Say how you know the advance arrived")));
}

export async function adminReleaseSlot(admin: User, bookingId: string, note: string): Promise<void> {
  await changeBooking(bookingId, asAdmin(admin), async (client, booking) => {
    assertStatus(booking, "advance_marked");
    await setStatus(client, booking, "released", admin, cleanNote(note, "Say why you're releasing the slot"));
  });
}

async function oweRefund(client: PoolClient, booking: LockedBooking, amount: number, now: Date) {
  if (amount === 0) return;
  await client.query("update bookings set refund_inr = $2, refund_status = 'due', refund_due_by = $3 where id = $1", [
    booking.id, amount, new Date(now.getTime() + settings.cancellation.refundWithinHours * HOUR),
  ]);
  await recordEvent(client, booking.id, "refund_due", null, formatInr(amount));
}

/** Money has only moved once the guest says they paid. */
const advancePaid = (booking: Pick<LockedBooking, "status" | "advance_inr">) => (booking.status === "accepted" ? 0 : booking.advance_inr);

/** `expectedRefund` is what the guest was shown. If time moved it past a limit, they are asked again. */
export async function cancelAsGuest(guest: User, bookingId: string, expectedRefund: number): Promise<void> {
  await changeBooking(bookingId, isGuest(guest), async (client, booking, now) => {
    assertStatus(booking, "accepted", "advance_marked", "confirmed");
    if (now >= booking.starts_at) throw new UserError("This booking has already started. If something is wrong, report a problem.");
    const refund = refundIfGuestCancels(advancePaid(booking), booking.starts_at, now);
    if (refund !== expectedRefund) {
      throw new UserError(`The refund for cancelling now is ${formatInr(refund)}. Check it, then cancel again if you still want to.`);
    }
    await setStatus(client, booking, "guest_cancelled", guest);
    await oweRefund(client, booking, refund, now);
  });
}

export async function cancelAsHost(host: User, bookingId: string, reason: string): Promise<void> {
  const note = cleanNote(reason, "Tell the guest why");
  await changeBooking(bookingId, isHost(host), async (client, booking, now) => {
    assertStatus(booking, "accepted", "advance_marked", "confirmed");
    if (now >= booking.ends_at) throw new UserError("This booking is already over.");
    await setStatus(client, booking, "host_cancelled", host, note);
    await oweRefund(client, booking, advancePaid(booking), now);
    const { rows } = await client.query<{ host_cancellations: number; status: string }>(
      "update listings set host_cancellations = host_cancellations + 1 where id = $1 returning host_cancellations, status",
      [booking.listing_id],
    );
    const listing = rows[0]!;
    const limit = settings.cancellation.hostCancellationsBeforePause;
    if (listing.host_cancellations >= limit && listing.status !== "paused" && listing.status !== "removed") {
      await pauseListing(client, booking.listing_id, `The host cancelled ${listing.host_cancellations} accepted bookings.`, null);
    }
  });
}

export async function markNoShow(host: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isHost(host), async (client, booking, now) => {
    assertStatus(booking, "confirmed");
    const from = noShowFrom(booking.starts_at);
    if (now < from) throw new UserError(`You can mark this from ${formatTime(from)}.`);
    await setStatus(client, booking, "no_show", host);
  });
}

/** The guest says the booking happened, or an admin confirms it. Only then does it count as completed. */
async function complete(client: PoolClient, booking: LockedBooking, now: Date, actor: User, note?: string) {
  if (now < booking.ends_at) throw new UserError("This booking isn't over yet.");
  await setStatus(client, booking, "completed", actor, note);
}

export const confirmItHappened = (guest: User, bookingId: string): Promise<void> =>
  changeBooking(bookingId, isGuest(guest), async (client, booking, now) => {
    assertStatus(booking, "confirmed");
    await complete(client, booking, now, guest);
  });

export const adminComplete = (admin: User, bookingId: string, note: string): Promise<void> =>
  changeBooking(bookingId, asAdmin(admin), async (client, booking, now) => {
    assertStatus(booking, "confirmed", "no_show");
    await complete(client, booking, now, admin, cleanNote(note, "Say how you know it happened"));
  });

/** An admin decides this after hearing from both sides. The guest is owed the whole advance. */
export async function markNotAsListed(admin: User, bookingId: string, note: string): Promise<void> {
  await changeBooking(bookingId, asAdmin(admin), async (client, booking, now) => {
    assertStatus(booking, "confirmed", "no_show", "completed");
    await setStatus(client, booking, "not_as_listed", admin, cleanNote(note, "Say what wasn't as listed"));
    await oweRefund(client, booking, booking.advance_inr, now);
  });
}

function assertRefund(booking: LockedBooking, ...allowed: LockedBooking["refund_status"][]) {
  if (!allowed.includes(booking.refund_status)) throw new UserError("This refund has already moved on. Reload the page to see where it is.");
}

export async function markRefundSent(host: User, bookingId: string, reference: string): Promise<void> {
  const refundReference = cleanReference(reference);
  await changeBooking(bookingId, isHost(host), async (client, booking, now) => {
    assertRefund(booking, "due");
    await client.query("update bookings set refund_status = 'sent', refund_sent_at = $2, refund_reference = $3 where id = $1", [
      booking.id, now, refundReference,
    ]);
    await recordEvent(client, booking.id, "refund_sent", host.id);
  });
}

export async function markRefundReceived(guest: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isGuest(guest), async (client, booking, now) => {
    assertRefund(booking, "due", "sent");
    await client.query("update bookings set refund_status = 'received', refund_received_at = $2 where id = $1", [booking.id, now]);
    await recordEvent(client, booking.id, "refund_received", guest.id);
  });
}

/** The guest says a refund marked as sent never arrived, so it is due again. */
export async function reportRefundMissing(guest: User, bookingId: string): Promise<void> {
  await changeBooking(bookingId, isGuest(guest), async (client, booking) => {
    assertRefund(booking, "sent");
    await client.query("update bookings set refund_status = 'due', refund_sent_at = null, refund_reference = null where id = $1", [booking.id]);
    await recordEvent(client, booking.id, "refund_missing", guest.id);
  });
}

/** For when an admin finds that nothing is owed, such as an advance that never arrived. */
export async function waiveRefund(admin: User, bookingId: string, note: string): Promise<void> {
  await changeBooking(bookingId, asAdmin(admin), async (client, booking) => {
    assertRefund(booking, "due", "sent");
    await client.query("update bookings set refund_status = 'waived' where id = $1", [booking.id]);
    await recordEvent(client, booking.id, "refund_waived", admin.id, cleanNote(note, "Say why nothing is owed"));
  });
}
