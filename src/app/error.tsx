"use client";

import { Page } from "@/components/page";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Page title="Something went wrong" intro={<p>It&apos;s a problem on our side. Nothing was changed. Try again in a minute.</p>}>
      <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
    </Page>
  );
}
