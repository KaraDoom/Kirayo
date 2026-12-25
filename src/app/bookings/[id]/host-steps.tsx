import { Disclosure } from "@/components/disclosure";
import { FieldError, Form, SubmitButton, TextField } from "@/components/form";
import { settings } from "@/config/settings";
import type { BookingView } from "@/lib/bookings/queries";
import { noShowFrom } from "@/lib/bookings/rules";
import { formatInr, formatTime } from "@/lib/format";
import { acceptBooking, cancelAsHost, confirmAdvance, declineBooking, markNoShow, reportAdvanceMissing } from "../actions";
import { Closed } from "./closed";

/** What the host can do next. */
export function HostSteps({ booking, now }: { booking: BookingView; now: Date }) {
  const amount = formatInr(booking.advance_inr);
  const guest = booking.guest_name ?? "the guest";
  const over = now >= booking.ends_at;
  switch (booking.status) {
    case "requested":
      return (
        <section>
          <h2 className="text-title">Reply by {formatTime(booking.reply_by)}</h2>
          <p className="mt-2 max-w-[60ch]">
            Accepting holds the slot and {settings.booking.gapMinutes[booking.type]} minutes after it. Other requests for the same time are declined.
          </p>
          <Form action={acceptBooking.bind(null, booking.id)} className="mt-6">
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" name="checked_free" className="mt-1 size-5 shrink-0 accent-ink" aria-describedby="checked_free-error" />
              <span>I&apos;ve checked this slot is free</span>
            </label>
            <FieldError name="checked_free" />
            <div className="mt-3">
              <SubmitButton busy="Accepting…">Accept</SubmitButton>
            </div>
          </Form>
          <Form action={declineBooking.bind(null, booking.id)} confirm="Decline this request?" className="mt-3">
            <SubmitButton busy="Declining…" className="btn">Decline</SubmitButton>
          </Form>
        </section>
      );
    case "accepted":
      return (
        <section>
          <h2 className="text-title">Waiting for {guest} to pay {amount}</h2>
          <p className="mt-2 max-w-[60ch]">They have until {booking.pay_by && formatTime(booking.pay_by)}. If they don&apos;t pay, the slot is free again.</p>
          <Cancel booking={booking} />
        </section>
      );
    case "advance_marked":
      return (
        <section>
          <h2 className="text-title">Check that {amount} from {guest} has arrived</h2>
          <p className="mt-2 max-w-[60ch]">
            {booking.advance_marked_at && `They marked it as paid on ${formatTime(booking.advance_marked_at)}. `}
            {booking.payment_reference && `The UPI reference is ${booking.payment_reference}. `}
            Look in your bank or UPI app, not at a screenshot. Confirming gives them your exact address.
          </p>
          <Form action={confirmAdvance.bind(null, booking.id)} className="mt-6">
            <SubmitButton busy="Confirming…">I&apos;ve received {amount}</SubmitButton>
          </Form>
          {booking.advance_disputed_at ? (
            <p className="mt-4 max-w-[60ch] rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
              You told Kirayo it hasn&apos;t arrived. The slot stays held while we check. If it arrives, confirm it here.
            </p>
          ) : (
            <Form action={reportAdvanceMissing.bind(null, booking.id)} confirm="Tell Kirayo the advance hasn't arrived?" className="mt-3">
              <SubmitButton busy="Sending…" className="btn">It hasn&apos;t arrived</SubmitButton>
            </Form>
          )}
          {!over && <Cancel booking={booking} />}
        </section>
      );
    case "confirmed":
      return (
        <section>
          <h2 className="text-title">Confirmed</h2>
          <p className="mt-2 max-w-[60ch]">
            {over
              ? "The booking is over. It counts as completed once the guest or Kirayo confirms it happened."
              : `${guest} pays you ${formatInr(booking.total_inr - booking.advance_inr)} on arrival.`}
          </p>
          {now >= noShowFrom(booking.starts_at) && (
            <Form
              action={markNoShow.bind(null, booking.id)} className="mt-6"
              confirm="Mark that the guest didn't arrive and didn't contact you? You keep the advance."
            >
              <SubmitButton busy="Saving…" className="btn">The guest didn&apos;t arrive</SubmitButton>
            </Form>
          )}
          {!over && <Cancel booking={booking} />}
        </section>
      );
    default:
      return <Closed booking={booking} />;
  }
}

function Cancel({ booking }: { booking: BookingView }) {
  const { hostCancellationsBeforePause, refundWithinHours } = settings.cancellation;
  return (
    <Disclosure label="Cancel booking">
      <p className="max-w-[60ch]">
        {booking.status !== "accepted" && `You'll owe the guest their whole ${formatInr(booking.advance_inr)} advance within ${refundWithinHours} hours. `}
        After {hostCancellationsBeforePause} cancellations, the listing is paused until Kirayo reviews it.
      </p>
      <Form action={cancelAsHost.bind(null, booking.id)} className="mt-4">
        <TextField name="reason" label="Reason" hint="The guest sees this." maxLength={500} className="max-w-md" />
        <div className="mt-4">
          <SubmitButton busy="Cancelling…" className="btn">Yes, cancel it</SubmitButton>
        </div>
      </Form>
    </Disclosure>
  );
}
