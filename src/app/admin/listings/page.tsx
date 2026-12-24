import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { DemoTag } from "@/components/status-tag";
import { areaLabel } from "@/config/areas";
import { formatTime } from "@/lib/format";
import { checkKeys, countByStatus, listForReview } from "@/lib/listings/admin";
import { listingTypes, statusLabels, type ListingStatus } from "@/lib/listings/schema";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Listing approvals" };

const tabs: ListingStatus[] = ["pending", "changes_needed", "live", "paused", "draft"];

const emptyText: Partial<Record<ListingStatus, string>> = {
  pending: "Nothing is waiting. New listings show up here when a host sends one for approval.",
  changes_needed: "No listings are waiting on their host.",
  live: "No listings are live yet. Approve one and it appears here.",
  paused: "No listings are paused.",
  draft: "No drafts. Listings that hosts haven't finished show up here.",
};

export default async function AdminListingsPage({ searchParams }: PageProps<"/admin/listings">) {
  const admin = await requireAdmin("/admin/listings");
  const asked = (await searchParams).status;
  const status = tabs.find((tab) => tab === asked) ?? "pending";
  const [rows, counts] = await Promise.all([listForReview(admin, status), countByStatus(admin)]);

  return (
    <Page title="Listing approvals">
      <Link href="/admin/listings/new" className="btn">
        Create a listing for a host
      </Link>
      <nav aria-label="Listing status" className="mt-8 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab}
            href={`/admin/listings?status=${tab}`}
            aria-current={tab === status ? "page" : undefined}
            className={`btn btn-small ${tab === status ? "btn-primary" : ""}`}
          >
            {statusLabels[tab]} ({counts[tab] ?? 0})
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="mt-8 border-t border-ink py-8">{emptyText[status]}</p>
      ) : (
        <ul className="ruled mt-8">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-x-8 gap-y-2 py-5 md:grid-cols-[2fr_1fr_1fr_auto] md:items-center">
              <div className="min-w-0">
                <h2 className="text-title">{row.title}</h2>
                <p className="text-muted">
                  {listingTypes[row.type]}, {areaLabel(row.area)}
                </p>
              </div>
              <p>
                {row.host_name ?? "No name yet"}
                {row.submitted_at && <span className="block text-sm text-muted">Sent {formatTime(row.submitted_at)}</span>}
              </p>
              <p className="flex flex-wrap items-center gap-2">
                {row.checks_passed} of {checkKeys.length} checks done {row.is_demo && <DemoTag />}
              </p>
              <Link href={`/admin/listings/${row.id}`} className="btn btn-small justify-self-start">
                Review<span className="sr-only"> {row.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
