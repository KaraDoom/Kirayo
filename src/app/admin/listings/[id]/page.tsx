import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { approve, requestChanges, resume, saveChecks } from "@/app/admin/actions";
import { Form, SubmitButton, TextArea, TextField } from "@/components/form";
import { ListingDetails, PriceList } from "@/components/listing-details";
import { Page } from "@/components/page";
import { Photo } from "@/components/photo";
import { DemoTag, StatusTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { formatPhone, formatTime, todayInIndia } from "@/lib/format";
import { checkKeys, checks, getReview } from "@/lib/listings/admin";
import { getManagedListing } from "@/lib/listings/queries";
import { listingTypes, missingFields } from "@/lib/listings/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Review listing" };

export default async function ReviewPage({ params }: PageProps<"/admin/listings/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/listings/${id}`);
  const listing = await getManagedListing(id, admin);
  if (!listing) notFound();
  const review = await getReview(admin, id);
  const saved = new Map(review.checks.map((check) => [check.check_key, check]));
  const missing = missingFields(listing);
  const allPassed = checkKeys.every((key) => saved.get(key)?.passed);
  const canSendBack = listing.status === "pending" || listing.status === "live";

  const help: Record<(typeof checkKeys)[number], string> = {
    phone_verified: review.host.phone_verified_at
      ? `The host signed in with a code on ${formatTime(review.host.phone_verified_at)}.`
      : "The host hasn't signed in with this number yet.",
    id_seen: "Look at the ID. Don't copy it or write down its number.",
    right_to_rent_seen: "Ownership papers, a lease, or the owner's permission.",
    upi_name_matches: listing.upi_name ? `The UPI account is in the name of ${listing.upi_name}.` : "No UPI details yet.",
    space_visited: "The visit date is shown on the listing.",
  };

  return (
    <Page back={{ href: "/admin/listings", label: "Listing approvals" }} title={listing.title} intro={<p>{listingTypes[listing.type]}, {areaLabel(listing.area)}</p>}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusTag status={listing.status} />
        {listing.is_demo && <DemoTag />}
        <Link href={`/spaces/${id}`} className="link inline-flex min-h-11 items-center">Preview</Link>
        <Link href={`/host/listings/${id}`} className="link inline-flex min-h-11 items-center">Edit listing</Link>
      </div>

      {listing.status === "paused" && (
        <div className="mt-6 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
          <p><strong>Paused.</strong> {listing.last_note}</p>
          <p className="mt-1">Talk to the host first. Resuming starts their count of cancellations again.</p>
          <Form action={resume.bind(null, id)} className="mt-3">
            <SubmitButton busy="Resuming…" className="btn">Resume listing</SubmitButton>
          </Form>
        </div>
      )}

      <div className="mt-8 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="min-w-0 lg:order-2">
          <div className="well p-5 sm:p-6">
            <h2 className="text-title">Checks before approval</h2>
            {/* The key resets the ticks when the listing changes under them. */}
            <Form key={listing.version} action={saveChecks.bind(null, id, listing.version)}>
              <ul className="mt-4 divide-y divide-rule">
                {checkKeys.map((key) => {
                  const check = saved.get(key);
                  return (
                    <li key={key} className="py-3">
                      <label className="flex min-h-11 items-center gap-3 font-semibold">
                        <input type="checkbox" name={key} defaultChecked={check?.passed} aria-describedby={`${key}-help`} className="size-5 shrink-0 accent-ink" />
                        {checks[key]}
                      </label>
                      <p id={`${key}-help`} className="pl-8 text-sm text-ink-2">
                        {help[key]}
                        {check && (
                          <span className="mt-1 block text-muted">
                            {check.passed ? "Ticked" : "Left unticked"} by {check.checked_by_name}, {formatTime(check.checked_at)}
                          </span>
                        )}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <TextField name="visited_on" label="Visit date" type="date" max={todayInIndia()} defaultValue={listing.visited_on ?? ""} className="mt-2" />
              <div className="mt-5">
                <SubmitButton busy="Saving…" className="btn w-full bg-paper">Save checks</SubmitButton>
              </div>
            </Form>
            {listing.status === "pending" &&
              (allPassed && missing.length === 0 ? (
                <Form action={approve.bind(null, id, listing.version)} className="mt-3">
                  <SubmitButton busy="Approving…" className="btn btn-primary w-full">Approve and go live</SubmitButton>
                </Form>
              ) : (
                <p className="mt-4 text-sm">
                  {missing.length > 0 ? `Still missing: ${missing.join(", ")}.` : "Save all five checks and the approve button appears here."}
                </p>
              ))}
          </div>

          {canSendBack && (
            <Form action={requestChanges.bind(null, id)} className="mt-8">
              <TextArea
                name="note" rows={3}
                label={listing.status === "live" ? "Take it down and ask for changes" : "Send back to the host"}
                hint="The host sees this note."
              />
              <div className="mt-3">
                <SubmitButton busy="Sending…" className="btn">{listing.status === "live" ? "Take down" : "Send back"}</SubmitButton>
              </div>
            </Form>
          )}
        </div>

        <div className="min-w-0">
          <section aria-labelledby="private">
            <h2 id="private" className="text-title">Only Kirayo and the host see this</h2>
            <dl className="ruled mt-4">
              <Fact label="Host">{review.host.name ?? "No name yet"}</Fact>
              <Fact label="Mobile">{formatPhone(review.host.phone)}</Fact>
              <Fact label="Email">{review.host.email ?? "Not added yet"}</Fact>
              <Fact label="Address">
                {listing.address ? [listing.address, listing.landmark, listing.pin_code].filter(Boolean).join(", ") : "Not added yet"}
              </Fact>
              <Fact label="UPI">{listing.upi_id ? `${listing.upi_id}, ${listing.upi_name}` : "Not added yet"}</Fact>
            </dl>
          </section>
          {listing.photos.length > 0 && (
            <ul className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {listing.photos.map((photo, index) => (
                <li key={photo.id}>
                  <a href={`/photos/${photo.id}?size=large`} target="_blank" rel="noreferrer">
                    <Photo id={photo.id} alt={`Photo ${index + 1}, open full size`} sizes="(min-width: 64rem) 250px, 50vw" className="aspect-4/3 w-full" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-12 grid gap-14">
            <section>
              <h2 className="mb-4 text-title">Price and charges</h2>
              <PriceList listing={listing} />
            </section>
            <ListingDetails listing={listing} />
          </div>
        </div>
      </div>
    </Page>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 py-3 sm:grid-cols-[8rem_1fr]">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
