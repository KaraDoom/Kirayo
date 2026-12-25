import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Form, SelectField, SubmitButton, TextArea } from "@/components/form";
import { Page } from "@/components/page";
import { getListing } from "@/lib/listings/queries";
import { reportReasons } from "@/lib/report-reasons";
import { requireUser } from "@/lib/session";
import { reportListing } from "./actions";

export const metadata: Metadata = { title: "Report this listing" };

export default async function ReportListingPage({ params }: PageProps<"/spaces/[id]/report">) {
  const { id } = await params;
  await requireUser(`/spaces/${id}/report`);
  const listing = await getListing(id, null);
  if (!listing) notFound();
  return (
    <Page back={{ href: `/spaces/${listing.id}`, label: "Back to the space" }} title="Report this listing" intro={<p>{listing.title}. Only Kirayo reads your report. The host isn&apos;t told who sent it.</p>} narrow>
      <Form action={reportListing.bind(null, id)} className="grid gap-6">
        <SelectField name="reason" label="What's wrong?">
          {Object.entries(reportReasons.listing).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextArea name="details" label="Tell us more" maxLength={2000} />
        <div><SubmitButton busy="Sending…">Send report</SubmitButton></div>
      </Form>
    </Page>
  );
}
