import { FieldError, Form, SubmitButton } from "@/components/form";
import { settings } from "@/config/settings";
import type { BookingView } from "@/lib/bookings/queries";
import { formatTime } from "@/lib/format";
import { acceptBooking, declineBooking } from "../actions";
import { Closed } from "./closed";

/** What the host can do next. */
export function HostSteps({ booking }: { booking: BookingView }) {
  if (booking.status === "requested") {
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
  }
  return <Closed booking={booking} />;
}
