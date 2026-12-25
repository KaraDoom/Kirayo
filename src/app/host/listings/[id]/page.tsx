import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { DemoTag, StatusTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { getManagedListing } from "@/lib/listings/queries";
import { listingTypes, missingFields } from "@/lib/listings/schema";
import { requireUser } from "@/lib/session";
import { DetailsForm } from "./details-form";
import { PaymentForm } from "./payment-form";
import { PhotoManager } from "./photo-manager";
import { SubmitListing } from "./submit-listing";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: PageProps<"/host/listings/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/host/listings/${id}`);
  const listing = await getManagedListing(id, user);
  if (!listing) notFound();

  const missing = missingFields(listing);
  const canSubmit = listing.status === "draft" || listing.status === "changes_needed";

  return (
    <Page back={{ href: "/host", label: "Your spaces" }} title={listing.title} intro={<p>{listingTypes[listing.type]}, {areaLabel(listing.area)}</p>}>
      <div className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <StatusTag status={listing.status} />
          {listing.is_demo && <DemoTag />}
          <Link href={`/spaces/${listing.id}`} className="link inline-flex min-h-11 items-center">
            Preview
          </Link>
          {user.is_admin && (
            <Link href={`/admin/listings/${listing.id}`} className="link inline-flex min-h-11 items-center">
              Back to review
            </Link>
          )}
        </div>
        {listing.status === "changes_needed" && listing.last_note && (
          <p className="mt-4 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
            <strong>Kirayo asked:</strong> {listing.last_note}
          </p>
        )}
        {listing.status === "paused" && (
          <p className="mt-4 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
            <strong>Paused.</strong> {listing.last_note} Kirayo will contact you.
          </p>
        )}
        {listing.status === "live" && !user.is_admin && (
          <p className="mt-4 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
            This listing is live. Saving any change takes it offline until Kirayo approves it again.
          </p>
        )}

        <section className="mt-12" aria-labelledby="details">
          <h2 id="details" className="text-page">Details</h2>
          <DetailsForm listing={listing} />
        </section>

        <section className="mt-20" aria-labelledby="photos">
          <h2 id="photos" className="text-page">Photos</h2>
          <PhotoManager listingId={listing.id} title={listing.title} photos={listing.photos} />
        </section>

        <section className="mt-20" aria-labelledby="payment">
          <h2 id="payment" className="text-page">Where guests pay you</h2>
          <PaymentForm listingId={listing.id} upiId={listing.upi_id} upiName={listing.upi_name} />
        </section>

        {canSubmit && (
          <section className="mt-20 border-t border-ink pt-8" aria-labelledby="submit">
            <h2 id="submit" className="text-page">Send for approval</h2>
            <SubmitListing listingId={listing.id} missing={missing} />
          </section>
        )}
      </div>
    </Page>
  );
}
