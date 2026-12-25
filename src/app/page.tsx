import Link from "next/link";
import { ListingGrid } from "@/components/listing-card";
import { Icon } from "@/components/icon";
import { NoGuarantee, RefundRules } from "@/components/refund-rules";
import { SearchForm } from "@/components/search-form";
import { settings } from "@/config/settings";
import { areaLabel } from "@/config/areas";
import { countOf, formatInr } from "@/lib/format";
import { countLiveListings, searchListings } from "@/lib/listings/queries";

const making = [
  { type: "podcast", icon: "mic", title: "A podcast", text: "Rooms set up for recording." },
  { type: "kitchen", icon: "pot", title: "A cooking video", text: "Kitchens ready to cook and shoot in." },
] as const;

export default async function HomePage() {
  const [{ cards }, live] = await Promise.all([searchListings({}), countLiveListings()]);
  const { booking, hostPlan } = settings;

  const payments = [
    ["You send a request", "₹0", `At least ${booking.minimumNoticeHours} hours ahead. You see the full price first.`],
    ["The host accepts", `${booking.advancePercent}%`, `Paid to the host by UPI within ${booking.payAdvanceHours} hours, to keep your slot.`],
    ["You arrive", `${100 - booking.advancePercent}%`, "The balance, paid to the host at the space."],
    ["Kirayo's commission", "₹0", "Kirayo never takes a share or holds your money."],
  ] as const;

  return (
    <>
      <section className="container-page grid gap-x-16 gap-y-8 py-10 md:py-16 lg:grid-cols-[5fr_6fr] lg:items-center">
        <div>
          <h1 className="max-w-[16ch] text-display lg:max-w-[12ch]">Book a podcast room or kitchen studio</h1>
          <p className="mt-5 text-lead text-ink-2">By the hour, in Gurugram and South Delhi.</p>
        </div>
        <div className="well p-5 sm:p-8">
          <SearchForm />
        </div>
      </section>

      <section className="container-page py-6 md:py-10">
        <h2 className="text-page">What are you making?</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {making.map(({ type, icon, title, text }) => (
            <li key={type}>
              <Link href={`/search?type=${type}`} className="choice-card">
                <span className="grid size-16 shrink-0 place-items-center rounded-control bg-accent-soft text-accent-soft-ink"><Icon name={icon} size={32} /></span>
                <span className="min-w-0">
                  <span className="block text-title font-bold tracking-tight">{title}</span>
                  <span className="mt-1 block text-ink-2">{text}</span>
                  {live.byType[type] > 0 && <span className="mt-1 block font-semibold">{countOf(live.byType[type], "space", "spaces")}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {live.areas.length > 0 && (
          <>
            <h3 className="mt-10 text-title">Or start with an area</h3>
            <ul className="mt-4 flex flex-wrap gap-2">
              {live.areas.slice(0, 8).map(({ slug, total }) => (
                <li key={slug}>
                  <Link href={`/search?area=${slug}`} className="btn btn-small">{areaLabel(slug)} ({total})</Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="container-page py-14 lg:py-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-12">
          <h2 className="text-section">Spaces by the hour</h2>
          {cards.length > 0 && <Link href="/search" className="link inline-flex min-h-11 items-center">See all spaces</Link>}
        </div>
        {cards.length > 0 ? (
          <ListingGrid cards={cards.slice(0, cards.length < 6 ? 3 : 6)} />
        ) : (
          <p className="border-t border-ink py-8 text-lead">No spaces are live yet. Each one is checked before it appears here.</p>
        )}
      </section>

      <section className="container-page py-14 lg:py-28">
        <h2 className="max-w-[16ch] text-section">What you pay, and when</h2>
        <ol className="ruled mt-8 md:mt-12">
          {payments.map(([when, amount, note]) => (
            <li key={when} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-5 md:grid-cols-[4fr_2fr_6fr] md:py-6">
              <h3 className="text-title">{when}</h3>
              <p className="text-page font-bold tracking-tight tabular-nums">{amount}</p>
              <p className="col-span-2 max-w-[52ch] md:col-span-1">{note}</p>
            </li>
          ))}
        </ol>
        <Link href="/how-it-works" className="btn mt-8">See how it works, step by step</Link>
      </section>

      <section className="border-y border-rule bg-paper-2">
        <div className="container-page grid gap-x-16 gap-y-8 py-14 lg:grid-cols-[4fr_7fr] lg:py-28">
          <div>
            <h2 className="text-section">If plans change</h2>
            <p className="mt-5 max-w-[40ch]"><NoGuarantee /></p>
          </div>
          <RefundRules />
        </div>
      </section>

      <section className="bg-ink text-paper">
        <div className="container-page grid gap-x-16 gap-y-8 py-16 lg:grid-cols-[7fr_5fr] lg:items-end lg:py-28">
          <h2 className="max-w-[14ch] text-section">Your room can earn between shoots</h2>
          <div>
            <p className="text-lead">
              Guests pay you directly. Kirayo is {formatInr(hostPlan.monthlyFeeInr)} a month, starting after{" "}
              {hostPlan.startsAfterCompletedBookings} completed bookings.
            </p>
            <Link href="/host" className="btn btn-invert mt-6">List your space</Link>
          </div>
        </div>
      </section>
    </>
  );
}
