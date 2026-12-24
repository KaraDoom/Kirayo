import { ChoiceField, Form, SubmitButton, TextArea } from "@/components/form";
import { settings } from "@/config/settings";
import type { User } from "@/lib/auth";
import { listBookingEvents } from "@/lib/bookings/admin";
import type { BookingView } from "@/lib/bookings/queries";
import { refundIsOpen } from "@/lib/bookings/status";
import { formatInr, formatTime } from "@/lib/format";
import { decideAsAdmin, type AdminDecision } from "../actions";

const eventNames: Record<string, string> = {
  requested: "Requested", accepted: "Accepted", declined: "Declined", expired: "Ran out of time", released: "Slot released",
  withdrawn: "Withdrawn", advance_marked: "Advance marked as paid", advance_disputed: "Host says the advance hasn't arrived",
  confirmed: "Confirmed", completed: "Completed", guest_cancelled: "Cancelled by the guest", host_cancelled: "Cancelled by the host",
  no_show: "Guest didn't arrive", not_as_listed: "Space wasn't as listed", refund_due: "Refund owed", refund_sent: "Refund marked as sent",
  refund_received: "Refund received", refund_missing: "Guest says the refund hasn't arrived", refund_waived: "Refund not owed",
};

function choicesFor(booking: BookingView): Partial<Record<AdminDecision, string>> {
  const choices: Partial<Record<AdminDecision, string>> = {};
  if (booking.status === "advance_marked") {
    choices.confirm_advance = "Advance arrived, confirm the booking";
    choices.release_slot = "Advance never arrived, release the slot";
  }
  if ((booking.status === "confirmed" && booking.ends_at <= new Date()) || booking.status === "no_show") {
    choices.complete = "It happened, mark it completed";
  }
  if (["confirmed", "no_show", "completed"].includes(booking.status)) choices.not_as_listed = "Not given or not as listed, host owes the advance back";
  if (refundIsOpen(booking.refund_status)) choices.waive_refund = "No refund is owed";
  return choices;
}

/** Decisions and history, for admins only. */
export async function AdminSteps({ booking, admin }: { booking: BookingView; admin: User }) {
  const events = await listBookingEvents(admin, booking.id);
  const choices = choicesFor(booking);
  return (
    <section className="border-t border-ink pt-6">
      <h2 className="text-title">Only admins see this</h2>
      {booking.status === "advance_marked" && booking.advance_marked_at && (
        <p className="mt-2 max-w-[60ch]">
          The guest marked {formatInr(booking.advance_inr)} as paid on {formatTime(booking.advance_marked_at)}
          {booking.payment_reference && `, reference ${booking.payment_reference}`}.{" "}
          {booking.advance_disputed_at ? "The host says it hasn't arrived." : `It is flagged after ${settings.booking.flagUnconfirmedAdvanceHours} hours.`}
        </p>
      )}
      {Object.keys(choices).length > 0 && (
        <Form action={decideAsAdmin.bind(null, booking.id)} confirm="Save this decision? The guest and host will see the result." className="mt-6">
          <ChoiceField name="decision" label="Decide for them" hint="Talk to both sides first." options={choices as Record<string, string>} />
          <TextArea name="note" label="Why" hint="The guest and host can see this." rows={3} maxLength={500} className="mt-5 max-w-xl" />
          <div className="mt-4"><SubmitButton busy="Saving…">Save decision</SubmitButton></div>
        </Form>
      )}
      <h3 className="mt-10 font-semibold">History</h3>
      <ol className="ruled mt-3">
        {events.map((event, index) => (
          <li key={index} className="grid gap-x-6 py-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
            <span className="text-muted">{formatTime(event.at)}</span>
            <span>
              {eventNames[event.event] ?? event.event}{event.actor_name && `, ${event.actor_name}`}
              {event.note && <span className="block text-sm text-ink-2">{event.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
