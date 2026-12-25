import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingPrice } from "@/components/booking-price";
import { BookingProgress } from "@/components/booking-progress";
import { ListingGrid } from "@/components/listing-card";
import { Page } from "@/components/page";
import { BookingTag, DemoTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { getBooking, similarSpaces, type BookingView } from "@/lib/bookings/queries";
import type { BookingStatus } from "@/lib/bookings/status";
import { countOf, formatPhone, formatSlot } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { AdminSteps } from "./admin-steps";
import { GuestSteps } from "./guest-steps";
import { HostSteps } from "./host-steps";
import { Problems } from "./problems";
import { Refund } from "./refund";
import { BookingReview } from "./review";

export const metadata: Metadata = { title: "Booking" };

const listOf = {
  guest: { href: "/bookings", label: "My bookings" },
  host: { href: "/host/requests", label: "Requests" },
  admin: { href: "/admin/bookings", label: "Bookings" },
};

const needsAnotherSpace: BookingStatus[] = ["declined", "expired", "host_cancelled"];

export default async function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/bookings/${id}`);
  const booking = await getBooking(id, user);
  if (!booking) notFound();
  const now = new Date();
  const similar = booking.role === "guest" && needsAnotherSpace.includes(booking.status) ? await similarSpaces(booking) : null;

  return (
    <Page back={listOf[booking.role]} title={booking.listing_title} intro={<p>{formatSlot(booking.starts_at, booking.ends_at)}</p>}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <BookingTag status={booking.status} />
        {booking.is_demo && <DemoTag />}
        <Link href={`/spaces/${booking.listing_id}`} className="link inline-flex min-h-11 items-center">
          See the space
        </Link>
      </div>
      <BookingProgress status={booking.status} />
      <div className="mt-8 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="grid min-w-0 content-start gap-14">
          {booking.role === "guest" && <GuestSteps booking={booking} now={now} />}
          {booking.role === "host" && <HostSteps booking={booking} now={now} />}
          <Refund booking={booking} />
          {booking.status === "completed" && <BookingReview booking={booking} />}
          <Facts booking={booking} />
          {booking.role !== "admin" && <Problems booking={booking} user={user} now={now} />}
          {user.is_admin && <AdminSteps booking={booking} admin={user} />}
        </div>
        <section aria-label="Price" className="well self-start p-5 sm:p-6">
          <h2 className="mb-4 text-title">Price</h2>
          <BookingPrice {...booking} />
        </section>
      </div>
      {similar && similar.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-6 text-page">Similar spaces free at this time</h2>
          <ListingGrid cards={similar} />
        </section>
      )}
      {similar?.length === 0 && (
        <p className="mt-14">
          No similar space is free at this time. <Link href="/search" className="link">Search other dates</Link>
        </p>
      )}
    </Page>
  );
}

function Facts({ booking }: { booking: BookingView }) {
  const rows: [string, React.ReactNode][] = [
    ["Where", booking.address ?? `${areaLabel(booking.area)}${booking.role === "guest" ? ". You get the exact address once the booking is confirmed." : ""}`],
    ["People", countOf(booking.people, "person", "people")],
    ["Purpose", booking.purpose],
  ];
  if (booking.role !== "guest") rows.push(["Guest", <Person key="guest" name={booking.guest_name} phone={booking.guest_phone} />]);
  if (booking.role !== "host") rows.push(["Host", <Person key="host" name={booking.host_name} phone={booking.host_phone} />]);
  return (
    <section>
      <h2 className="mb-4 text-title">Details</h2>
      <dl className="ruled">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)] gap-x-6 py-3">
            <dt className="text-muted">{label}</dt>
            <dd className="whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Person({ name, phone }: { name: string | null; phone: string | null }) {
  return (
    <>
      {name ?? "No name yet"}
      {phone && (
        <>
          , <a href={`tel:${phone}`} className="link">{formatPhone(phone)}</a>
        </>
      )}
    </>
  );
}
