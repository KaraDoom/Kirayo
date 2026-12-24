"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { formAction, readText, type FormState } from "@/lib/actions";
import { requestCode, saveProfile, verifyCode } from "@/lib/auth";
import { parsePhone } from "@/lib/format";
import { fieldErrors } from "@/lib/listings/schema";
import { safePath } from "@/lib/safe-path";
import { clearSession, currentUser, startSession } from "@/lib/session";

export type SignInState = FormState & { phone?: string; codeOnScreen?: string | null };

export async function sendCode(_: SignInState, form: FormData): Promise<SignInState> {
  const phone = parsePhone(readText(form, "phone"));
  if (!phone) return { errors: { phone: "Enter a 10-digit Indian mobile number." } };
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  let codeOnScreen: string | null = null;
  const state = await formAction(async () => {
    ({ codeOnScreen } = await requestCode(phone, forwarded ?? "unknown", readText(form, "test_password")));
    return {};
  });
  return state.error ? state : { phone, codeOnScreen };
}

export async function checkCode(_: FormState, form: FormData): Promise<FormState> {
  const phone = parsePhone(readText(form, "phone"));
  const code = readText(form, "code").replace(/\s/g, "");
  if (!phone || !/^\d{6}$/.test(code)) return { errors: { code: "Enter the 6-digit code." } };
  let next = safePath(form.get("next"));
  const state = await formAction(async () => {
    const { token, user } = await verifyCode(phone, code);
    await startSession(token);
    if (!user.name || !user.email) next = `/welcome?next=${encodeURIComponent(next)}`;
    return {};
  });
  if (state.error) return state;
  redirect(next);
}

const profile = z.object({
  name: z.string().min(2, "Enter your name.").max(80, "Keep your name under 80 characters."),
  email: z.email("Enter an email address like name@example.com.").max(200, "That email address is too long."),
});

export async function saveAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const parsed = profile.safeParse({ name: readText(form, "name"), email: readText(form, "email").toLowerCase() });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  await saveProfile(user.id, parsed.data.name, parsed.data.email);
  if (form.has("next")) redirect(safePath(form.get("next")));
  return { success: `Saved. Booking emails will go to ${parsed.data.email}.` };
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

