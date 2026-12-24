import type { Metadata } from "next";
import Link from "next/link";
import { BookingList } from "@/components/booking-list";
import { Page } from "@/components/page";
import { listGuestBookings } from "@/lib/bookings/queries";
import { isActive } from "@/lib/bookings/status";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "My bookings" };

export default async function MyBookingsPage() {
  const rows = await listGuestBookings(await requireUser("/bookings"));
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
              <BookingList rows={active} />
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
