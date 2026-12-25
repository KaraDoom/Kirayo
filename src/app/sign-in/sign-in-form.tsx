"use client";

import { startTransition, useActionState, useState } from "react";
import { Form, SubmitButton, TextField } from "@/components/form";
import { settings } from "@/config/settings";
import { formatPhone } from "@/lib/format";
import { checkCode, sendCode, type SignInState } from "./actions";

export function SignInForm({ next, askTestPassword }: { next: string; askTestPassword: boolean }) {
  const [sent, setSent] = useState<SignInState | null>(null);
  const [testPassword, setTestPassword] = useState("");

  async function send(state: SignInState, form: FormData) {
    const result = await sendCode(state, form);
    if (result.phone) {
      setTestPassword(String(form.get("test_password") ?? ""));
      setSent(result);
    }
    return result;
  }

  if (!sent?.phone) {
    return (
      <Form action={send}>
        <TextField
          name="phone" label="Mobile number" hint={askTestPassword ? undefined : "We'll text you a 6-digit code."} type="tel" inputMode="tel"
          autoComplete="tel" placeholder="98000 00000" autoFocus
        />
        {askTestPassword && (
          <TextField
            name="test_password" label="Test password" hint="Set by the site's owner. No text is sent."
            type="password" autoComplete="current-password" defaultValue={testPassword} className="mt-5"
          />
        )}
        <div className="mt-6">
          <SubmitButton busy="Sending…">Send code</SubmitButton>
        </div>
      </Form>
    );
  }

  return (
    <>
      <p className="mb-6">
        {sent.codeOnScreen ? "Enter the code for" : "We sent a code to"} <strong className="whitespace-nowrap">{formatPhone(sent.phone)}</strong>. It works for{" "}
        {settings.signIn.codeMinutes} minutes.
      </p>
      {sent.codeOnScreen && (
        <p role="status" className="mb-6 rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
          Test mode, no text was sent. Your code is <strong className="tabular-nums">{sent.codeOnScreen}</strong>.
        </p>
      )}
      <Form action={checkCode}>
        <input type="hidden" name="phone" value={sent.phone} />
        <input type="hidden" name="next" value={next} />
        <TextField
          name="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={7}
          enterKeyHint="done" autoFocus
        />
        <div className="mt-6">
          <SubmitButton busy="Checking…">Sign in</SubmitButton>
        </div>
      </Form>
      <div className="mt-6 flex flex-wrap gap-x-6">
        <Resend phone={sent.phone} testPassword={testPassword} onSent={setSent} />
        <button type="button" className="link min-h-11" onClick={() => setSent(null)}>
          Use another number
        </button>
      </div>
    </>
  );
}

function Resend({ phone, testPassword, onSent }: { phone: string; testPassword: string; onSent: (state: SignInState) => void }) {
  const [state, resend, pending] = useActionState(async (previous: SignInState) => {
    const form = new FormData();
    form.set("phone", phone);
    form.set("test_password", testPassword);
    const result = await sendCode(previous, form);
    if (result.phone) onSent(result);
    return result.phone ? { success: "New code sent." } : result;
  }, {});
  return (
    <div>
      <button type="button" className="link min-h-11" disabled={pending} onClick={() => startTransition(() => resend())}>
        {pending ? "Sending…" : "Send a new code"}
      </button>
      <p aria-live="polite" className="text-sm">
        {state.error ?? state.success}
      </p>
    </div>
  );
}
