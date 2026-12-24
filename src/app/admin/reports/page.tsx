import type { Metadata } from "next";
import Link from "next/link";
import { Form, SubmitButton, TextArea } from "@/components/form";
import { Page } from "@/components/page";
import { ReportPhotos } from "@/components/report-photos";
import { Reviews } from "@/components/reviews";
import { Tabs } from "@/components/tabs";
import { formatTime } from "@/lib/format";
import { reasonLabel } from "@/lib/report-reasons";
import { listReports, type AdminReport } from "@/lib/reports";
import { listAllReviews } from "@/lib/reviews";
import { requireAdmin } from "@/lib/session";
import { closeReport, setReviewHidden } from "../actions";

export const metadata: Metadata = { title: "Reports" };

export default async function AdminReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const admin = await requireAdmin("/admin/reports");
  const { view } = await searchParams;
  return (
    <Page title="Reports and reviews">
      <Tabs
        label="Lists"
        tabs={[
          { href: "/admin/reports", label: "Open reports", current: view !== "closed" && view !== "reviews" },
          { href: "/admin/reports?view=closed", label: "Closed reports", current: view === "closed" },
          { href: "/admin/reports?view=reviews", label: "Reviews", current: view === "reviews" },
        ]}
      />
      {view === "reviews" ? <ReviewList reviews={await listAllReviews(admin)} /> : <ReportList reports={await listReports(admin, view !== "closed")} />}
    </Page>
  );
}

function ReviewList({ reviews }: { reviews: Awaited<ReturnType<typeof listAllReviews>> }) {
  if (reviews.length === 0) return <p className="border-t border-ink py-8">No reviews yet.</p>;
  const byId = new Map(reviews.map((review) => [review.id, review]));
  return (
    <Reviews
      reviews={reviews}
      action={({ id }) => {
        const review = byId.get(id)!;
        return (
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Link href={`/bookings/${review.booking_id}`} className="link inline-flex min-h-11 items-center">{review.listing_title}</Link>
            <Form action={setReviewHidden.bind(null, id, !review.hidden_at)}>
              <SubmitButton busy="Saving…" className="btn btn-small">{review.hidden_at ? "Show again" : "Hide from the listing"}</SubmitButton>
            </Form>
          </div>
        );
      }}
    />
  );
}

function ReportList({ reports }: { reports: AdminReport[] }) {
  if (reports.length === 0) return <p className="border-t border-ink py-8">No reports here.</p>;
  return (
    <ul className="ruled">
      {reports.map((report) => (
        <li key={report.id} className="grid gap-x-12 gap-y-5 py-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0">
            <h2 className="text-title">{reasonLabel(report.reason)}</h2>
            <p className="text-sm text-muted">From {report.reporter_name ?? "someone"}, {formatTime(report.created_at)}</p>
            <p className="mt-3 max-w-[65ch] whitespace-pre-line">{report.details}</p>
            <ReportPhotos ids={report.photos} />
            <p className="mt-3 flex flex-wrap gap-x-5">
              {report.booking_id ? (
                <Link href={`/bookings/${report.booking_id}`} className="link inline-flex min-h-11 items-center">Open the booking</Link>
              ) : (
                <Link href={`/admin/listings/${report.listing_id}`} className="link inline-flex min-h-11 items-center">Open {report.listing_title}</Link>
              )}
              <Link href={`/admin/users/${report.host_id}`} className="link inline-flex min-h-11 items-center">Host: {report.host_name ?? "no name"}</Link>
              {report.guest_id && <Link href={`/admin/users/${report.guest_id}`} className="link inline-flex min-h-11 items-center">Guest: {report.guest_name ?? "no name"}</Link>}
              {!report.guest_id && <Link href={`/admin/users/${report.reporter_id}`} className="link inline-flex min-h-11 items-center">Reporter</Link>}
            </p>
          </div>
          {report.answer ? (
            <p><strong>Answer:</strong> {report.answer}</p>
          ) : (
            <Form action={closeReport.bind(null, report.id)}>
              <TextArea
                name="answer" label="Close with an answer" rows={3} maxLength={1000}
                hint={report.kind === "listing" ? "Kept with the report." : "The person who reported it sees this."}
              />
              <div className="mt-3"><SubmitButton busy="Closing…" className="btn">Close report</SubmitButton></div>
            </Form>
          )}
        </li>
      ))}
    </ul>
  );
}
