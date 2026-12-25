import type { Metadata } from "next";
import Link from "next/link";
import { BookingList } from "@/components/booking-list";
import { Page } from "@/components/page";
import { listGuestBookings, type BookingListRow } from "@/lib/bookings/queries";
import { isActive } from "@/lib/bookings/status";
import { formatInr, formatTime } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "My bookings" };

/** What happens next, in one line. */
function nextStep(row: BookingListRow, now: Date): string {
  if (row.status === "requested") return `The host has until ${formatTime(row.reply_by)} to reply`;
  if (row.status === "accepted") return `Pay ${formatInr(row.advance_inr)}${row.pay_by ? ` by ${formatTime(row.pay_by)}` : ""} to keep the slot`;
  if (row.status === "advance_marked") return "Waiting for the host to confirm your advance";
  if (now >= row.ends_at) return "Tell us if this booking happened";
  return `Open it for the address. Pay ${formatInr(row.total_inr - row.advance_inr)} when you arrive`;
}

export default async function MyBookingsPage() {
  const rows = await listGuestBookings(await requireUser("/bookings"));
  const now = new Date();
  const active = rows.filter((row) => isActive(row.status)).reverse();
  const past = rows.filter((row) => !isActive(row.status));

  return (
    <Page title="My bookings">
      {rows.length === 0 ? (
        <>
          <p className="mb-6">You haven&apos;t asked for a space yet.</p>
          <Link href="/search" className="btn btn-primary">Find a space</Link>
        </>
      ) : (
        <div className="grid gap-14">
          {active.length > 0 && (
            <section>
              <h2 className="mb-4 text-title">Open</h2>
              <BookingList rows={active} detail={(row) => nextStep(row, now)} />
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 className="mb-4 text-title">Finished</h2>
              <BookingList rows={past} />
            </section>
          )}
        </div>
      )}
    </Page>
  );
}
