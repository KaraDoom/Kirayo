import { Form, SubmitButton, TextField } from "@/components/form";
import type { BookingView } from "@/lib/bookings/queries";
import { formatInr, formatPhone, formatTime } from "@/lib/format";
import { markRefundReceived, markRefundSent, reportRefundMissing } from "../actions";

/** Where a refund stands: owed, sent, received, or found not to be owed. */
export function Refund({ booking }: { booking: BookingView }) {
  const { refund_status: status, role, refund_due_by, refund_sent_at, refund_received_at, refund_reference } = booking;
  if (status === "none") return null;
  const amount = formatInr(booking.refund_inr);
  const reference = refund_reference ? ` The UPI reference is ${refund_reference}.` : "";

  const received = role === "guest" && (
    <Form action={markRefundReceived.bind(null, booking.id)} confirm={`Has ${amount} reached your account?`} className="mt-5">
      <SubmitButton busy="Saving…" className={`btn ${status === "sent" ? "btn-primary" : ""}`}>I&apos;ve received {amount}</SubmitButton>
    </Form>
  );

  if (status === "due") {
    const deadline = refund_due_by && formatTime(refund_due_by);
    return (
      <section>
        <h2 className="text-title">{role === "host" ? `Send ${amount} back by ${deadline}` : `The host owes ${role === "guest" ? "you" : "the guest"} ${amount}`}</h2>
        {role === "guest" && (
          <p className="mt-2 max-w-[60ch]">
            They should send it by {deadline}. {booking.host_phone && <>Call them on <Phone number={booking.host_phone} /> if it doesn&apos;t arrive.</>}
          </p>
        )}
        {role === "admin" && <p className="mt-2">Due by {deadline}.</p>}
        {role === "host" && (
          <>
            <p className="mt-2 max-w-[60ch]">
              Send it to the UPI account it came from. {booking.guest_phone && <>If you can&apos;t find it, call the guest on <Phone number={booking.guest_phone} />.</>}
            </p>
            <Form action={markRefundSent.bind(null, booking.id)} className="mt-5">
              <TextField name="reference" label="UPI reference number (optional)" hint="It helps the guest find your payment." maxLength={60} className="max-w-md" />
              <div className="mt-4"><SubmitButton busy="Saving…">I&apos;ve sent {amount}</SubmitButton></div>
            </Form>
          </>
        )}
        {received}
      </section>
    );
  }
  if (status === "sent") {
    return (
      <section>
        <h2 className="text-title">{role === "host" ? `You sent ${amount} back` : `The host says they sent ${amount}`}</h2>
        <p className="mt-2 max-w-[60ch]">
          Marked as sent on {refund_sent_at && formatTime(refund_sent_at)}.{reference}
          {role === "host" && " We're waiting for the guest to say it arrived."}
        </p>
        {received}
        {role === "guest" && (
          <Form action={reportRefundMissing.bind(null, booking.id)} confirm="Say that the refund hasn't arrived?" className="mt-3">
            <SubmitButton busy="Sending…" className="btn">It hasn&apos;t arrived</SubmitButton>
          </Form>
        )}
      </section>
    );
  }
  return (
    <section>
      <h2 className="text-title">{status === "received" ? `${amount} refund received` : "No refund owed"}</h2>
      <p className="mt-2 max-w-[60ch]">
        {status === "received" ? refund_received_at && `Marked as received on ${formatTime(refund_received_at)}.` : "Kirayo looked into this and found that nothing is owed."}
      </p>
    </section>
  );
}

const Phone = ({ number }: { number: string }) => <a href={`tel:${number}`} className="link">{formatPhone(number)}</a>;
