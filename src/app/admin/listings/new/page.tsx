import type { Metadata } from "next";
import { NewListingForm } from "@/components/new-listing-form";
import { Page } from "@/components/page";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Create a listing for a host" };

export default async function AdminNewListingPage() {
  await requireAdmin("/admin/listings/new");
  return (
    <Page back={{ href: "/admin/listings", label: "Listing approvals" }} title="Create a listing for a host" narrow>
      <NewListingForm forHost />
    </Page>
  );
}
