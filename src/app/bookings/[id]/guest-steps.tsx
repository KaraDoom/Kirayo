import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { Disclosure } from "@/components/disclosure";
import { FieldError, Form, SubmitButton, TextField } from "@/components/form";
import { NoGuarantee } from "@/components/refund-rules";
import { settings } from "@/config/settings";
import type { BookingView } from "@/lib/bookings/queries";
import { refundIfGuestCancels } from "@/lib/bookings/rules";
import { formatInr, formatTime } from "@/lib/format";
import { cancelAsGuest, confirmItHappened, markAdvancePaid, withdrawRequest } from "../actions";
import { Closed } from "./closed";

/** What the guest can do next. */
export function GuestSteps({ booking, now }: { booking: BookingView; now: Date }) {
  const started = now >= booking.starts_at;
  switch (booking.status) {
    case "requested":
      return (
        <section>
          <h2 className="text-title">The host has until {formatTime(booking.reply_by)} to reply</h2>
          <p className="mt-2 max-w-[60ch]">The slot isn&apos;t held yet. If they don&apos;t reply in time, you&apos;ll see similar spaces here.</p>
          <Form action={withdrawRequest.bind(null, booking.id)} confirm="Withdraw this request?" className="mt-6">
            <SubmitButton busy="Withdrawing…" className="btn">Withdraw request</SubmitButton>
          </Form>
        </section>
      );
    case "accepted":
      return (
        <section>
          <PayAdvance booking={booking} />
          {!started && <Cancel booking={booking} now={now} />}
        </section>
      );
    case "advance_marked":
      return (
        <section>
          <h2 className="text-title">Waiting for the host to confirm your {formatInr(booking.advance_inr)}</h2>
          <p className="mt-2 max-w-[60ch]">
            The slot stays held for you. If the host takes longer than {settings.booking.flagUnconfirmedAdvanceHours} hours, Kirayo steps in.
            You get the exact address once they confirm.
          </p>
          {!started && <Cancel booking={booking} now={now} />}
        </section>
      );
    case "confirmed":
      if (now >= booking.ends_at) {
        return (
          <section>
            <h2 className="text-title">Did this booking happen?</h2>
            <p className="mt-2 max-w-[60ch]">If it didn&apos;t, or something was wrong, report a problem below and Kirayo will look into it.</p>
            <Form action={confirmItHappened.bind(null, booking.id)} className="mt-6">
              <SubmitButton busy="Saving…">Yes, it happened</SubmitButton>
            </Form>
          </section>
        );
      }
      return (
        <section>
          <h2 className="text-title">Your booking is confirmed</h2>
          <p className="mt-2 max-w-[60ch]">
            Pay the host {formatInr(booking.total_inr - booking.advance_inr)} when you arrive. Call them if you&apos;re running late:
            after {settings.cancellation.noShowMinutes} minutes without contact, they can keep the advance.
          </p>
          {!started && <Cancel booking={booking} now={now} />}
        </section>
      );
    default:
      return <Closed booking={booking} />;
  }
}

function PayAdvance({ booking }: { booking: BookingView }) {
  const { payment, pay_by } = booking;
  if (!payment || !pay_by) return null;
  const amount = formatInr(booking.advance_inr);
  const upiLink = `upi://pay?${new URLSearchParams({
    pa: payment.upi_id, pn: payment.upi_name, am: String(booking.advance_inr), cu: "INR", tn: `Advance for ${booking.listing_title}`.slice(0, 50),
  }).toString().replaceAll("+", "%20")}`;
  return (
    <>
      <h2 className="text-title">Pay the {amount} advance by {formatTime(pay_by)}</h2>
      <p className="mt-2 max-w-[60ch]">After that the slot is released. You pay the host directly from your own UPI app.</p>
      <div className="well mt-5 p-5">
        <dl className="grid gap-4">
          <div>
            <dt className="text-sm text-muted">UPI ID</dt>
            <dd className="flex flex-wrap items-center justify-between gap-3 text-lead font-semibold">
              <span className="min-w-0 break-all">{payment.upi_id}</span>
              <CopyButton text={payment.upi_id} label="Copy" />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Name your UPI app should show</dt>
            <dd className="text-lead font-semibold">{payment.upi_name}</dd>
          </div>
        </dl>
        <a href={upiLink} className="btn mt-5 w-full bg-paper md:hidden">Open a UPI app</a>
      </div>
      <p className="mt-4 max-w-[60ch] text-sm text-ink-2">
        If the name is different, don&apos;t pay. <NoGuarantee /> <Link href="/terms" className="link">Read the refund rules</Link>
      </p>
      <Form action={markAdvancePaid.bind(null, booking.id)} className="mt-6">
        <TextField name="reference" label="UPI reference number (optional)" hint="It helps the host find your payment." maxLength={60} className="max-w-md" />
        <label className="mt-4 flex min-h-11 items-start gap-3">
          <input type="checkbox" name="paid" className="mt-1 size-5 shrink-0 accent-ink" aria-describedby="paid-error" />
          <span>I&apos;ve sent {amount} to {payment.upi_name}</span>
        </label>
        <FieldError name="paid" />
        <div className="mt-3">
          <SubmitButton busy="Saving…">Mark as paid</SubmitButton>
        </div>
      </Form>
    </>
  );
}

function Cancel({ booking, now }: { booking: BookingView; now: Date }) {
  const paid = booking.status !== "accepted";
  const refund = paid ? refundIfGuestCancels(booking.advance_inr, booking.starts_at, now) : 0;
  return (
    <Disclosure label="Cancel booking">
      <p className="max-w-[60ch]">
        {!paid
          ? "You haven't marked an advance as paid, so there is nothing to refund. If you did send money, mark it as paid first."
          : refund > 0
            ? `If you cancel now, the host owes you ${formatInr(refund)} of your ${formatInr(booking.advance_inr)} advance.`
            : `It's less than ${settings.cancellation.partRefundHoursBefore} hours before the start, so the host keeps your ${formatInr(booking.advance_inr)} advance.`}
      </p>
      {refund > 0 && <p className="mt-2 max-w-[60ch] text-sm text-ink-2"><NoGuarantee /></p>}
      <Form action={cancelAsGuest.bind(null, booking.id, refund)} className="mt-4">
        <SubmitButton busy="Cancelling…" className="btn">Yes, cancel it</SubmitButton>
      </Form>
    </Disclosure>
  );
}
