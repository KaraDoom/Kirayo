import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ListingDetails, PriceList } from "@/components/listing-details";
import { BackLink } from "@/components/page";
import { Photo } from "@/components/photo";
import { Reviews } from "@/components/reviews";
import { NoGuarantee, RefundRules } from "@/components/refund-rules";
import { DemoTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { formatDate } from "@/lib/format";
import { getListing } from "@/lib/listings/queries";
import { listingTypes, statusLabels } from "@/lib/listings/schema";
import { listReviews } from "@/lib/reviews";
import { currentUser } from "@/lib/session";

const load = cache(async (id: string) => getListing(id, await currentUser()));

export async function generateMetadata({ params }: PageProps<"/spaces/[id]">): Promise<Metadata> {
  const listing = await load((await params).id);
  if (!listing) return { title: "Space not found" };
  return {
    title: listing.title,
    description: `${listingTypes[listing.type]} by the hour in ${areaLabel(listing.area)}.`,
    robots: listing.is_demo || listing.status !== "live" ? { index: false } : undefined,
  };
}

export default async function ListingPage({ params }: PageProps<"/spaces/[id]">) {
  const listing = await load((await params).id);
  if (!listing) notFound();
  const reviews = await listReviews(listing.id);

  return (
    <div className="container-page pt-6 pb-20 md:pt-10 md:pb-28">
      {listing.status !== "live" && (
        <p className="mb-6 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
          <strong>Preview.</strong> Guests can&apos;t see this listing. Its status is: {statusLabels[listing.status].toLowerCase()}.
        </p>
      )}
      {listing.is_demo && (
        <p className="mb-6 rounded-control bg-paper-3 px-4 py-3">
          <strong>This is a demo listing.</strong> The space isn&apos;t real. You can try a booking, but don&apos;t send any money.
        </p>
      )}

      <BackLink href="/search">All spaces</BackLink>
      <h1 className="max-w-[24ch] text-page">{listing.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-lead text-ink-2">
          {listingTypes[listing.type]} in {areaLabel(listing.area)}
          {listing.max_people && `, up to ${listing.max_people} people`}
        </p>
        {listing.visited_on && <span className="tag tag-in">Visited by Kirayo on {formatDate(listing.visited_on)}</span>}
        {listing.is_demo && <DemoTag />}
      </div>

      {listing.photos.length > 0 && <Gallery title={listing.title} photos={listing.photos} />}

      <div className="mt-10 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <aside aria-label="Price" className="lg:order-2">
          <div className="well p-5 sm:p-6 lg:sticky lg:top-6">
            <PriceList listing={listing} />
            {listing.status === "live" && (
              <>
                <Link href={`/spaces/${listing.id}/book`} className="btn btn-primary mt-5 w-full">
                  Request to book
                </Link>
                <p className="mt-3 text-sm text-ink-2">Nothing to pay until the host accepts.</p>
              </>
            )}
          </div>
        </aside>
        <div className="min-w-0">
          <ListingDetails listing={listing} />
          <section className="mt-14">
            <h2 className="mb-4 text-title">Where it is</h2>
            <p className="max-w-[65ch]">
              {areaLabel(listing.area)}. You get the exact address once the host confirms your booking.
            </p>
          </section>
          <section className="mt-14">
            <h2 className="mb-4 text-title">If you cancel</h2>
            <RefundRules />
            <p className="mt-4 max-w-[65ch] text-sm text-ink-2"><NoGuarantee /></p>
          </section>
          {reviews.length > 0 && (
            <section className="mt-14">
              <h2 className="mb-4 text-title">Reviews from completed bookings</h2>
              <Reviews reviews={reviews} />
            </section>
          )}
          {listing.status === "live" && (
            <p className="mt-14">
              <Link href={`/spaces/${listing.id}/report`} className="link inline-flex min-h-11 items-center">Report this listing</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Gallery({ title, photos }: { title: string; photos: { id: string }[] }) {
  return (
    <ul
      tabIndex={0}
      aria-label={`${photos.length} photos of ${title}`}
      className="-mx-(--gutter) mt-6 flex snap-x snap-mandatory scroll-px-(--gutter) gap-3 overflow-x-auto overscroll-x-contain px-(--gutter) focus-visible:-outline-offset-2 md:mt-8 md:gap-4"
    >
      {photos.map((photo, index) => (
        <li key={photo.id} className="w-[88%] shrink-0 snap-start md:w-[62%] lg:w-[48%]">
          <Photo id={photo.id} alt={`${title}, photo ${index + 1} of ${photos.length}`} sizes="(min-width: 64rem) 48vw, 88vw" className="aspect-4/3 w-full" eager={index === 0} />
        </li>
      ))}
    </ul>
  );
}
