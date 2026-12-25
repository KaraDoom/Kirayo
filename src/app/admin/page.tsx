import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { getAdminWork } from "@/lib/overview";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminPage() {
  const { listings, bookings, reports, fees } = await getAdminWork(await requireAdmin("/admin"));
  const work: [string, number, string][] = [
    ["Requests waiting for a host", bookings.waiting, "/admin/bookings?view=waiting"],
    ["Advances to check", bookings.advances, "/admin/bookings?view=advances"],
    ["Refunds owed", bookings.refunds, "/admin/bookings?view=refunds"],
    ["Bookings to mark as completed", bookings.outcomes, "/admin/bookings?view=outcomes"],
    ["Open reports", reports, "/admin/reports"],
    ["Listings to approve", listings.pending ?? 0, "/admin/listings?status=pending"],
    ["Paused listings", listings.paused ?? 0, "/admin/listings?status=paused"],
    ["Host fees to collect", fees, "/admin/fees"],
  ];
  return (
    <Page title="What needs you">
      <ul className="ruled max-w-3xl">
        {work.map(([label, total, href]) => (
          <li key={href}>
            <Link href={href} className={`flex min-h-14 items-center justify-between gap-6 py-3 underline-offset-4 hover:underline ${total ? "font-semibold" : "text-muted"}`}>
              <span>{label}</span>
              <span className="text-title tabular-nums">{total}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
