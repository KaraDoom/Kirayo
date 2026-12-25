import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountFields } from "@/components/account-fields";
import { Form, SubmitButton } from "@/components/form";
import { Page } from "@/components/page";
import { safePath } from "@/lib/safe-path";
import { currentUser } from "@/lib/session";
import { saveAccount } from "../sign-in/actions";

export const metadata: Metadata = { title: "Finish your account" };

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const next = safePath((await searchParams).next);
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (user.name && user.email) redirect(next);
  return (
    <Page title="Finish your account" narrow>
      <Form action={saveAccount}>
        <input type="hidden" name="next" value={next} />
        <AccountFields name={user.name} email={user.email} />
        <div className="mt-6">
          <SubmitButton busy="Saving…">Save and continue</SubmitButton>
        </div>
      </Form>
    </Page>
  );
}
