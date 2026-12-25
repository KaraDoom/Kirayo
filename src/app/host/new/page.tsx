import type { Metadata } from "next";
import { NewListingForm } from "@/components/new-listing-form";
import { Page } from "@/components/page";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "List a space" };

export default async function NewListingPage() {
  await requireUser("/host/new");
  return (
    <Page back={{ href: "/host", label: "Your spaces" }} title="List your space" intro={<p>Start with the basics. You can save a draft and finish it later.</p>} narrow>
      <NewListingForm />
    </Page>
  );
}
