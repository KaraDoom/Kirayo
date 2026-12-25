import "server-only";
import type { PoolClient } from "pg";
import { settings } from "../../config/settings.ts";
import { queueEmail, type Message } from "../email/outbox.ts";
import { countOf, formatInr, formatSlot, formatTime } from "../format.ts";
import type { BookingStatus } from "./status.ts";

export type BookingEventName =
  | BookingStatus
  | "advance_disputed" | "refund_due" | "refund_sent" | "refund_received" | "refund_missing" | "refund_waived";

type Facts = {
  title: string; guest_id: string; host_id: string; guest_name: string | null; starts_at: Date; ends_at: Date; people: number;
  reply_by: Date; pay_by: Date | null; total_inr: number; advance_inr: number; refund_inr: number; refund_due_by: Date | null;
};
type Letter = [subject: string, text: string];
type Letters = { guest?: Letter; host?: Letter; admins?: Letter };

/** Who hears about each step, and what they read. No private details: the booking page has those. */
function lettersFor(event: BookingEventName, f: Facts): Letters {
  const slot = formatSlot(f.starts_at, f.ends_at);
  const guest = f.guest_name?.split(" ")[0] ?? "The guest";
  const about = `${f.title}, ${slot}`;
  const advance = formatInr(f.advance_inr);
  const refund = formatInr(f.refund_inr);
  switch (event) {
    case "requested":
      return {
        guest: [`Request sent for ${f.title}`, `You asked for ${about}. The full price is ${formatInr(f.total_inr)}. The host has until ${formatTime(f.reply_by)} to reply. Nothing to pay yet.`],
        host: [`New request for ${f.title}`, `${guest} asked for ${slot}, ${countOf(f.people, "person", "people")}, ${formatInr(f.total_inr)}. Accept or decline by ${formatTime(f.reply_by)}.`],
      };
    case "accepted":
      return { guest: [`Accepted: pay the advance for ${f.title}`, `The host accepted ${about}. Pay ${advance} by ${f.pay_by && formatTime(f.pay_by)} and mark it as paid, or the slot is released. Open the booking to see where to pay.`] };
    case "declined":
      return { guest: [`${f.title} isn't available`, `The host couldn't take ${about}. Open the booking to see similar spaces that are free.`] };
    case "expired":
      return {
        guest: [`No reply from ${f.title}`, `The host didn't reply in time for ${about}. Open the booking to see similar spaces that are free.`],
        host: [`You missed a request for ${f.title}`, `The time to reply to ${guest} about ${slot} has passed.`],
      };
    case "withdrawn":
      return { host: [`Request withdrawn for ${f.title}`, `${guest} no longer needs ${slot}.`] };
    case "advance_marked":
      return { host: [`Check for ${advance} from ${guest}`, `${guest} says they paid the ${advance} advance for ${about}. Check your bank or UPI app, then confirm it.`] };
    case "advance_disputed":
      return {
        guest: [`The host can't find your advance`, `The host says your ${advance} for ${about} hasn't arrived. The slot stays held while Kirayo checks. Keep your payment receipt ready.`],
        admins: [`Advance to check for ${f.title}`, `The host says ${advance} from ${guest} for ${about} hasn't arrived.`],
      };
    case "released":
      return {
        guest: [`Slot released at ${f.title}`, `The advance for ${about} wasn't confirmed, so the slot was released. If you paid, open the booking and report a problem.`],
        host: [`Slot free again at ${f.title}`, `The advance for ${slot} wasn't paid, so the slot is free again.`],
      };
    case "confirmed":
      return {
        guest: [`Confirmed: ${f.title}`, `Your booking for ${about} is confirmed. Open it for the exact address and the host's number. Pay ${formatInr(f.total_inr - f.advance_inr)} when you arrive.`],
        host: [`Confirmed: ${guest} at ${f.title}`, `${guest} is booked for ${slot}. They pay you ${formatInr(f.total_inr - f.advance_inr)} on arrival. Open the booking for their number.`],
      };
    case "guest_cancelled":
      return {
        guest: [`You cancelled ${f.title}`, `Your booking for ${about} is cancelled. Open it to see any refund you're owed.`],
        host: [`${guest} cancelled ${f.title}`, `The booking for ${slot} is cancelled and the slot is free again.`],
      };
    case "host_cancelled":
      return { guest: [`The host cancelled ${f.title}`, `Your booking for ${about} is cancelled. Open it for the reason, your refund and similar spaces.`] };
    case "refund_due": {
      const by = f.refund_due_by && formatTime(f.refund_due_by);
      return {
        guest: [`The host owes you ${refund}`, `Your refund for ${about} should arrive by ${by}. The host sends it straight to you. Kirayo doesn't hold the money, so it can't force a refund.`],
        host: [`Send ${refund} back to ${guest}`, `You owe a refund for ${about}. Send it by ${by}, then mark it as sent.`],
      };
    }
    case "refund_sent":
      return { guest: [`${refund} is on its way`, `The host says they sent your refund for ${about}. Check your account, then say if it arrived.`] };
    case "refund_received":
      return { host: [`${guest} received your refund`, `The ${refund} refund for ${about} is settled.`] };
    case "refund_missing":
      return {
        host: [`${guest} hasn't received the refund`, `The ${refund} refund for ${about} hasn't arrived. Check the payment and mark it as sent again.`],
        admins: [`Refund missing for ${f.title}`, `${guest} says the ${refund} refund for ${about} hasn't arrived.`],
      };
    case "refund_waived": {
      const letter: Letter = [`No refund owed for ${f.title}`, `Kirayo looked into ${about} and found that no refund is owed.`];
      return { guest: letter, host: letter };
    }
    case "no_show":
      return { guest: [`Marked as not arrived at ${f.title}`, `The host says you didn't arrive for ${about}, so they keep the advance. If that's wrong, open the booking and report a problem.`] };
    case "completed":
      return {
        guest: [`How was ${f.title}?`, `Your booking for ${about} is completed. You can review the space.`],
        host: [`Completed: ${f.title}`, `The booking for ${slot} counts as completed. If anything was damaged, report it within ${settings.damage.reportWithinHours} hours of the end.`],
      };
    case "not_as_listed": {
      const what = `Kirayo found that ${about} wasn't given as listed.`;
      return { guest: [`Kirayo's decision on ${f.title}`, `${what} The host owes you the whole advance.`], host: [`Kirayo's decision on ${f.title}`, `${what} You owe the guest the whole advance.`] };
    }
  }
}

const factColumns = `l.title, b.guest_id, l.host_id, g.name as guest_name, b.starts_at, b.ends_at, b.people, b.reply_by, b.pay_by,
  b.total_inr, b.advance_inr, b.refund_inr, b.refund_due_by`;
const factTables = "bookings b join listings l on l.id = b.listing_id join users g on g.id = b.guest_id";

/** Saves the emails for one step, inside the transaction that made it. */
export async function emailAboutBooking(client: PoolClient, bookingId: string, event: BookingEventName): Promise<void> {
  const { rows } = await client.query<Facts>(`select ${factColumns} from ${factTables} where b.id = $1`, [bookingId]);
  const facts = rows[0]!;
  const letters = lettersFor(event, facts);
  const send = async (to: Parameters<typeof queueEmail>[1], letter?: Letter, onceKey?: string) => {
    if (letter) await queueEmail(client, to, { subject: letter[0], text: letter[1], path: `/bookings/${bookingId}`, onceKey } satisfies Message);
  };
  await send({ userId: facts.guest_id }, letters.guest);
  await send({ userId: facts.host_id }, letters.host);
  await send("admins", letters.admins);
}

/** Emails that depend on the clock, not on what someone did. Each goes out once. */
export async function queueTimedEmails(client: PoolClient): Promise<void> {
  const over = await client.query<Facts & { id: string }>(
    `select b.id, ${factColumns} from ${factTables} where b.status = 'confirmed' and b.ends_at <= now()
        and not exists (select 1 from emails e where e.once_key = 'outcome:' || b.id || ':' || b.guest_id)`,
  );
  for (const f of over.rows) {
    await queueEmail(client, { userId: f.guest_id }, {
      subject: `Did your booking at ${f.title} happen?`, text: `Tell us if ${f.title}, ${formatSlot(f.starts_at, f.ends_at)}, went ahead. It takes one tap.`,
      path: `/bookings/${f.id}`, onceKey: `outcome:${f.id}`,
    });
  }
  const { flagUnconfirmedAdvanceHours } = settings.booking;
  const late = await client.query<Facts & { id: string }>(
    `select b.id, ${factColumns} from ${factTables}
      where b.status = 'advance_marked' and b.advance_marked_at <= now() - make_interval(hours => $1)`,
    [flagUnconfirmedAdvanceHours],
  );
  for (const f of late.rows) {
    await queueEmail(client, "admins", {
      subject: `Advance not confirmed for ${f.title}`,
      text: `The guest marked ${formatInr(f.advance_inr)} as paid more than ${flagUnconfirmedAdvanceHours} hours ago and the host hasn't confirmed it.`,
      path: `/bookings/${f.id}`, onceKey: `advance:${f.id}`,
    });
  }
}
