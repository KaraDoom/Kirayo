import { submitListing } from "@/app/host/actions";
import { Form, SubmitButton } from "@/components/form";

export function SubmitListing({ listingId, missing }: { listingId: string; missing: string[] }) {
  if (missing.length > 0) {
    return (
      <>
        <p className="mt-3">Before you can send it, add and save:</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 sm:columns-2">
          {missing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <Form action={submitListing.bind(null, listingId)}>
      <p className="mt-3 max-w-[60ch]">
        Everything is filled in. Kirayo will check your phone, ID and right to rent, match your UPI name and visit the
        space before it goes live.
      </p>
      <div className="mt-6">
        <SubmitButton busy="Sending…">Send for approval</SubmitButton>
      </div>
    </Form>
  );
}
