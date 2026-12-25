import "server-only";
import { env } from "../env.ts";
import { msg91Provider } from "./msg91-provider.ts";
import { testProvider } from "./test-provider.ts";

/**
 * To add a real provider: write a file here that exports an SmsProvider, add it
 * to this map, and allow its name for SMS_PROVIDER in src/lib/env.ts.
 */
export type SmsProvider = {
  /** Resolves once the provider has accepted the message. Throws if it hasn't. */
  sendCode(phone: string, code: string): Promise<void>;
  /** Only the test modes may set this. The code is then shown on screen. */
  showsCodeOnScreen: boolean;
};

const providers: Record<ReturnType<typeof env>["SMS_PROVIDER"], SmsProvider> = {
  test: testProvider,
  "private-test": testProvider,
  msg91: msg91Provider,
};

// env() refuses "test" in production. "private-test" is allowed there because
// requestCode() asks for TEST_PASSWORD first.
export const smsProvider = () => providers[env().SMS_PROVIDER];
