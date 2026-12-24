import type { EmailProvider } from "./index.ts";

/** Sends nothing. Admins can read what would have been sent under Admin, Emails. */
export const testProvider: EmailProvider = {
  async send() {},
  onlySaves: true,
};
