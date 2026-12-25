import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Page } from "@/components/page";
import { needsTestPassword } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { currentUser } from "@/lib/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safePath((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <Page title="Sign in with your phone" intro="New here? The same step creates your account." narrow>
      <SignInForm next={next} askTestPassword={needsTestPassword()} />
    </Page>
  );
}
