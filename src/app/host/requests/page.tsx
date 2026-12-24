import type { Metadata } from "next";
import { BookingList } from "@/components/booking-list";
import { Page } from "@/components/page";
import { listHostBookings, type BookingListRow } from "@/lib/bookings/queries";
import { heldStatuses, isActive } from "@/lib/bookings/status";
import { countOf, formatInr, formatTime } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Requests" };

const summary = (row: BookingListRow) =>
  `${row.guest_name ?? "Guest"}, ${countOf(row.people, "person", "people")}, ${formatInr(row.total_inr)}${row.status === "requested" ? `. Reply by ${formatTime(row.reply_by)}` : ""}`;

export default async function HostRequestsPage() {
  const rows = await listHostBookings(await requireUser("/host/requests"));
  const groups: [string, BookingListRow[]][] = [
    ["Waiting for your reply", rows.filter((row) => row.status === "requested")],
    ["Accepted", rows.filter((row) => heldStatuses.includes(row.status)).reverse()],
    ["Finished", rows.filter((row) => !isActive(row.status))],
  ];
  return (
    <Page title="Requests">
      {rows.length === 0 && <p>No requests yet. They show up here when a guest asks for one of your live spaces.</p>}
      <div className="grid gap-14">
        {groups.filter(([, group]) => group.length > 0).map(([title, group]) => (
          <section key={title}>
            <h2 className="mb-4 text-title">{title}</h2>
            <BookingList rows={group} detail={summary} />
          </section>
        ))}
      </div>
    </Page>
  );
}
