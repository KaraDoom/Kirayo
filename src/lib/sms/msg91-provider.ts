import { settings } from "../../config/settings.ts";
import { env } from "../env.ts";
import type { SmsProvider } from "./index.ts";

/** https://docs.msg91.com/reference/sendotp. Kirayo makes and checks the code; MSG91 only delivers it. */
export const msg91Provider: SmsProvider = {
  showsCodeOnScreen: false,
  async sendCode(phone, code) {
    const { MSG91_AUTH_KEY, MSG91_TEMPLATE_ID } = env();
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.search = new URLSearchParams({
      template_id: MSG91_TEMPLATE_ID!,
      mobile: phone.replace("+", ""),
      otp: code,
      otp_expiry: String(settings.signIn.codeMinutes),
    }).toString();
    const response = await fetch(url, {
      method: "POST",
      headers: { authkey: MSG91_AUTH_KEY!, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    // MSG91 can answer 200 and still refuse, so only "success" counts.
    const reply = (await response.json().catch(() => null)) as { type?: string; message?: string } | null;
    if (response.ok && reply?.type === "success") return;
    // The reason is logged. Long numbers are cut, so a phone or code never is.
    throw new Error(`MSG91 answered ${response.status}: ${String(reply?.message ?? "no reason given").replace(/\d{4,}/g, "…").slice(0, 300)}`);
  },
};
