import "server-only";
import { env } from "../env.ts";
import { resendProvider } from "./resend-provider.ts";
import { testProvider } from "./test-provider.ts";

export type Email = { id: string; to: string; subject: string; text: string };

/** Thrown when trying the same email again can't help, such as a bad address. */
export class PermanentEmailError extends Error {}

/**
 * To add a provider: write a file here that exports an EmailProvider, add it to
 * this map, and allow its name for EMAIL_PROVIDER in src/lib/env.ts.
 */
export type EmailProvider = {
  /** Resolves once the provider has accepted the email. The id stays the same on a retry. */
  send(email: Email): Promise<void>;
  /** Only for the test provider, which keeps emails instead of sending them. */
  onlySaves?: boolean;
};

const providers: Record<NonNullable<ReturnType<typeof env>["EMAIL_PROVIDER"]>, EmailProvider> = {
  test: testProvider,
  resend: resendProvider,
};

export const emailProvider = () => providers[env().EMAIL_PROVIDER ?? "test"];
