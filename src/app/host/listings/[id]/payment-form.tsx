import { savePaymentDetails } from "@/app/host/actions";
import { Form, SubmitButton, TextField } from "@/components/form";

export function PaymentForm({ listingId, upiId, upiName }: { listingId: string; upiId: string | null; upiName: string | null }) {
  return (
    <Form action={savePaymentDetails.bind(null, listingId)}>
      <p className="mt-3 max-w-[60ch]">
        Only a guest whose request you accept will see this. It is used for all your spaces, and changing it means Kirayo
        has to check them again.
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <TextField name="upi_id" label="UPI ID" placeholder="name@bank" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={upiId ?? ""} />
        <TextField name="upi_name" label="Name on the UPI account" autoComplete="name" defaultValue={upiName ?? ""} />
      </div>
      <div className="mt-6">
        <SubmitButton busy="Saving…" className="btn">Save UPI details</SubmitButton>
      </div>
    </Form>
  );
}
