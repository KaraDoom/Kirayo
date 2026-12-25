import "server-only";
import { after } from "next/server";
import { deliverEmails } from "./email/outbox.ts";
import { NotAllowedError, UserError } from "./errors.ts";

export type FormState = {
  /** Problems beside a field, by input name. */
  errors?: Record<string, string>;
  /** A problem with the whole form. */
  error?: string;
  success?: string;
};

/** Turns problems a person can fix into form messages. Anything else is a real failure. */
export async function formAction(run: () => Promise<FormState>): Promise<FormState> {
  // Sent once the answer is on its way, so nobody waits for the email service.
  after(() => deliverEmails().catch((error) => console.error("Sending emails failed", error)));
  try {
    return await run();
  } catch (error) {
    if (error instanceof UserError || error instanceof NotAllowedError) return { error: error.message };
    throw error;
  }
}

export const readText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};
