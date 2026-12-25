import Link from "next/link";
import { Page } from "@/components/page";

export default function NotFound() {
  return (
    <Page title="We can't find that page" intro={<p>The link may be old, or the space may no longer be listed.</p>}>
      <Link href="/search" className="btn btn-primary">Find a space</Link>
    </Page>
  );
}
