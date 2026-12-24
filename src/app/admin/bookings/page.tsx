import type { Metadata } from "next";
import { BookingList } from "@/components/booking-list";
import { Page } from "@/components/page";
import { Tabs } from "@/components/tabs";
import {
  adminViewLabel, adminViews, countAdminBookings, listAdminBookings, replyReminderLink, type AdminBookingRow,
} from "@/lib/bookings/admin";
import { refundIsOpen } from "@/lib/bookings/status";
import { formatInr, formatTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Bookings" };

const deadline = (row: AdminBookingRow) => {
  if (row.status === "requested") return `. Reply by ${formatTime(row.reply_by)}`;
  if (row.refund_due_by && refundIsOpen(row.refund_status)) {
    return `. ${formatInr(row.refund_inr)} refund ${row.refund_status === "sent" ? "marked as sent" : `due by ${formatTime(row.refund_due_by)}`}`;
  }
  return "";
};
const summary = (row: AdminBookingRow) =>
  `${row.guest_name ?? "Guest"} with ${row.host_name ?? "host"}, ${formatInr(row.total_inr)}${deadline(row)}`;

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const admin = await requireAdmin("/admin/bookings");
  const asked = (await searchParams).view;
  const view = adminViews.find((name) => name === asked) ?? "waiting";
  const rows = await listAdminBookings(admin, view);
  const counts = await countAdminBookings(admin);

  return (
    <Page title="Bookings">
      <Tabs
        label="Booking lists"
        tabs={adminViews.map((name) => ({ href: `/admin/bookings?view=${name}`, label: `${adminViewLabel(name)} (${counts[name]})`, current: name === view }))}
      />
      <h2 className="sr-only">{adminViewLabel(view)}</h2>
      {rows.length === 0 ? (
        <p className="border-t border-ink py-8">Nothing here right now.</p>
      ) : (
        <BookingList
          rows={rows}
          detail={summary}
          action={(row) =>
            row.status === "requested" && (
              <a href={replyReminderLink(row)} target="_blank" rel="noreferrer" className="btn btn-small btn-primary">
                WhatsApp the host<span className="sr-only"> about {row.listing_title} (opens WhatsApp)</span>
              </a>
            )
          }
        />
      )}
    </Page>
  );
}
