import type { Metadata } from "next";
import { AccountFields } from "@/components/account-fields";
import { Form, SubmitButton } from "@/components/form";
import { Page } from "@/components/page";
import { formatPhone, formatTime } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { listWarnings } from "@/lib/users";
import { saveAccount, signOut } from "../sign-in/actions";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const warnings = await listWarnings(user);
  return (
    <Page title="Your account" intro={<p>Signed in as {formatPhone(user.phone)}.</p>} narrow>
      {warnings.map((warning) => (
        <p key={warning.at.getTime()} className="mb-6 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
          <strong>Warning from Kirayo, {formatTime(warning.at)}.</strong> {warning.note}
        </p>
      ))}
      <Form action={saveAccount}>
        <AccountFields name={user.name} email={user.email} />
        <div className="mt-6">
          <SubmitButton busy="Saving…">Save changes</SubmitButton>
        </div>
      </Form>
      <form action={signOut} className="mt-10 border-t border-rule pt-6">
        <button type="submit" className="btn">
          Sign out
        </button>
      </form>
    </Page>
  );
}
