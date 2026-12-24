import type { SmsProvider } from "./index.ts";

/** Sends nothing. The sign-in screen shows the code instead. Never for production. */
export const testProvider: SmsProvider = {
  async sendCode() {},
  showsCodeOnScreen: true,
};
