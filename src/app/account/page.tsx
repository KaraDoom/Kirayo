import type { Metadata } from "next";
import { AccountFields } from "@/components/account-fields";
import { Form, SubmitButton } from "@/components/form";
import { Page } from "@/components/page";
import { formatPhone } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { saveAccount, signOut } from "../sign-in/actions";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  return (
    <Page title="Your account" intro={<p>Signed in as {formatPhone(user.phone)}.</p>} narrow>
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
