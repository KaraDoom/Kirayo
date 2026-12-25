import { env } from "../env.ts";
import { PermanentEmailError, type EmailProvider } from "./index.ts";

/** https://resend.com/docs/api-reference/emails/send-email */
export const resendProvider: EmailProvider = {
  async send({ id, to, subject, text }) {
    const { RESEND_API_KEY, EMAIL_FROM } = env();
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": id },
      body: JSON.stringify({ from: EMAIL_FROM, to, subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return;
    const problem = `Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`;
    // The email itself was refused. A wrong key or a busy service can still be put right.
    if (response.status === 400 || response.status === 422) throw new PermanentEmailError(problem);
    throw new Error(problem);
  },
};
