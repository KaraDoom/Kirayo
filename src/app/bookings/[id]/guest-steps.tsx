import { Form, SubmitButton } from "@/components/form";
import type { BookingView } from "@/lib/bookings/queries";
import { formatTime } from "@/lib/format";
import { withdrawRequest } from "../actions";
import { Closed } from "./closed";

/** What the guest can do next. */
export function GuestSteps({ booking }: { booking: BookingView }) {
  if (booking.status === "requested") {
    return (
      <section>
        <h2 className="text-title">The host has until {formatTime(booking.reply_by)} to reply</h2>
        <p className="mt-2 max-w-[60ch]">The slot isn&apos;t held yet. If they don&apos;t reply in time, you&apos;ll see similar spaces here.</p>
        <Form action={withdrawRequest.bind(null, booking.id)} confirm="Withdraw this request?" className="mt-6">
          <SubmitButton busy="Withdrawing…" className="btn">Withdraw request</SubmitButton>
        </Form>
      </section>
    );
  }
  return <Closed booking={booking} />;
}
