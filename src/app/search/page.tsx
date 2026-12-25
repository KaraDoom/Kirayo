import type { Metadata } from "next";
import Link from "next/link";
import { ListingGrid } from "@/components/listing-card";
import { Page } from "@/components/page";
import { SearchForm } from "@/components/search-form";
import { areaLabel, isArea } from "@/config/areas";
import { settings } from "@/config/settings";
import { formatDate, formatInr, isCalendarDate, todayInIndia } from "@/lib/format";
import { searchListings, type SearchFilters } from "@/lib/listings/queries";
import { isListingType } from "@/lib/listings/schema";

export const metadata: Metadata = { title: "Find a space" };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const query = await searchParams;
  const text = (name: string) => (typeof query[name] === "string" ? query[name].trim() : "");
  const values = { type: text("type"), area: text("area"), date: text("date"), price: text("price") };

  const problems: string[] = [];
  const filters: SearchFilters = {};
  if (isListingType(values.type)) filters.type = values.type;
  if (isArea(values.area)) filters.area = values.area;
  if (values.date) {
    if (isCalendarDate(values.date) && values.date >= todayInIndia()) filters.date = values.date;
    else problems.push("That date has passed or isn't valid, so it was left out.");
  }
  if (values.price) {
    const price = Number(values.price.replace(/[₹,\s]/g, ""));
    if (Number.isInteger(price) && price > 0 && price <= 1_000_000) filters.maxPrice = price;
    else problems.push("The price needs to be a whole number of rupees, so it was left out.");
  }
  const page = Number(text("page"));
  filters.page = Number.isInteger(page) && page > 0 && page < 1000 ? page : 1;

  const { total, cards } = await searchListings(filters);
  const pages = Math.ceil(total / settings.listing.resultsPerPage);
  const pageLink = (number: number) =>
    `/search?${new URLSearchParams([...Object.entries(values).filter(([, value]) => value), ["page", String(number)]])}`;

  const summary = [
    filters.area && `in ${areaLabel(filters.area)}`,
    filters.maxPrice && `up to ${formatInr(filters.maxPrice)} an hour`,
    filters.date && `open on ${formatDate(filters.date)}`,
  ].filter(Boolean).join(", ");
  const noun = filters.type === "podcast" ? "podcast room" : filters.type === "kitchen" ? "kitchen studio" : "space";

  return (
    <Page title="Find a space">
      <div className="well p-5 sm:p-6">
        {/* The key refills the fields when someone follows a link to another search. */}
        <SearchForm key={JSON.stringify(values)} values={values} compact />
      </div>
      {problems.length > 0 && <p className="mt-4 font-semibold text-error">{problems.join(" ")}</p>}

      <div role="status">
        <h2 className="mt-10 mb-6 text-title">
          {total} {noun}{total === 1 ? "" : "s"} {summary}
        </h2>
      </div>
      {cards.length > 0 ? (
        <ListingGrid cards={cards} />
      ) : (
        <div className="border-t border-ink py-8">
          <p className="mb-5 max-w-[60ch] text-lead">
            {total > 0 ? "There are no more spaces on this page." : "Nothing matches yet. Try another area, date or price."}
          </p>
          <Link href="/search" className="btn">Show all spaces</Link>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-14 flex items-center gap-4">
          {filters.page > 1 && <Link href={pageLink(filters.page - 1)} className="btn">Previous</Link>}
          <span>Page {filters.page} of {pages}</span>
          {filters.page < pages && <Link href={pageLink(filters.page + 1)} className="btn">Next</Link>}
        </nav>
      )}
    </Page>
  );
}
