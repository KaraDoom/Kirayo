import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { areaLabel } from "@/config/areas";
import { getBusyTimes } from "@/lib/bookings/queries";
import { getListing } from "@/lib/listings/queries";
import { requireUser } from "@/lib/session";
import { RequestForm } from "./request-form";

export const metadata: Metadata = { title: "Request to book" };

export default async function BookPage({ params }: PageProps<"/spaces/[id]/book">) {
  const { id } = await params;
  const user = await requireUser(`/spaces/${id}/book`);
  const [listing, busy] = await Promise.all([getListing(id, user), getBusyTimes(id)]);
  if (!listing || listing.status !== "live") notFound();
  const { hourly_price_inr, minimum_hours, max_people, overtime_price_inr } = listing;
  // A live listing always has these. The database enforces it.
  if (!hourly_price_inr || !minimum_hours || !max_people) notFound();

  return (
    <Page
      title="Request to book"
      intro={
        <p>
          <Link href={`/spaces/${id}`} className="link">{listing.title}</Link>, {areaLabel(listing.area)}
        </p>
      }
    >
      {listing.is_demo && (
        <p className="mb-8 rounded-control bg-paper-3 px-4 py-3">
          <strong>This is a demo listing.</strong> The space isn&apos;t real. Don&apos;t send any money.
        </p>
      )}
      <RequestForm
        listing={{
          id, type: listing.type, hours: listing.hours, charges: listing.charges, hourly_price_inr, minimum_hours,
          max_people, overtime_price_inr: overtime_price_inr ?? 0, security_deposit_inr: listing.security_deposit_inr,
        }}
        busy={busy}
        now={new Date()}
      />
    </Page>
  );
}
