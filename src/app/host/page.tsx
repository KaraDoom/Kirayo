import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { DemoTag, StatusTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { settings } from "@/config/settings";
import { countHostWork } from "@/lib/bookings/queries";
import { countOf, formatInr } from "@/lib/format";
import { listHostListings } from "@/lib/listings/queries";
import { listingTypes } from "@/lib/listings/schema";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your spaces" };

export default async function HostPage() {
  const user = await requireUser("/host");
  const listings = await listHostListings(user);
  const { monthlyFeeInr, startsAfterCompletedBookings } = settings.hostPlan;

  if (listings.length === 0) {
    return (
      <Page
        title="Rent out your space by the hour"
        intro={
          <p>
            Guests pay you directly. Kirayo costs {formatInr(monthlyFeeInr)} a month, starting after{" "}
            {startsAfterCompletedBookings} completed bookings.
          </p>
        }
      >
        <p className="mb-6 max-w-[60ch]">
          Add the details, photos and your UPI ID. Someone from Kirayo checks every space before it goes live.
        </p>
        <Link href="/host/new" className="btn btn-primary">
          List a space
        </Link>
      </Page>
    );
  }

  const work = await countHostWork(user);
  const todo = [
    work.waiting && `${countOf(work.waiting, "request", "requests")} to answer`,
    work.advances && `${countOf(work.advances, "advance", "advances")} to confirm`,
    work.refunds && `${countOf(work.refunds, "refund", "refunds")} to send`,
  ].filter(Boolean);

  return (
    <Page title="Your spaces">
      {todo.length > 0 && (
        <div className="well mb-8 flex flex-wrap items-center justify-between gap-4 p-5">
          <p className="text-lead font-semibold">You have {todo.join(", ")}.</p>
          <Link href="/host/requests" className="btn btn-primary">Open requests</Link>
        </div>
      )}
      <Link href="/host/new" className="btn mb-8">
        List another space
      </Link>
      <ul className="ruled">
        {listings.map((listing) => (
          <li key={listing.id} className="grid gap-x-8 gap-y-2 py-5 md:grid-cols-[1fr_auto_auto] md:items-center">
            <div className="min-w-0">
              <h2 className="text-title">{listing.title}</h2>
              <p className="text-muted">
                {listingTypes[listing.type]}, {areaLabel(listing.area)}
              </p>
              {listing.status === "paused" && (
                <p className="mt-2 max-w-[60ch]">
                  <strong>Paused.</strong> {listing.last_note} Kirayo will contact you.
                </p>
              )}
              {listing.status === "changes_needed" && listing.last_note && (
                <p className="mt-2 max-w-[60ch]">
                  <strong>Kirayo asked:</strong> {listing.last_note}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusTag status={listing.status} />
              {listing.is_demo && <DemoTag />}
            </div>
            <Link href={`/host/listings/${listing.id}`} className="btn btn-small justify-self-start">
              Edit<span className="sr-only"> {listing.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
