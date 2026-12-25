import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import "./helpers.ts";
import { env } from "../src/lib/env.ts";
import { smsProvider } from "../src/lib/sms/index.ts";

Object.assign(env(), { SMS_PROVIDER: "msg91", MSG91_AUTH_KEY: "key", MSG91_TEMPLATE_ID: "template" });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const answerWith = (body: string, status = 200) => {
  const calls: { url: URL; init: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(String(url)), init: init! });
    return new Response(body, { status });
  };
  return calls;
};

test("MSG91 gets Kirayo's own code, and the code is never shown on screen", async () => {
  const calls = answerWith('{"type":"success","request_id":"1"}');
  await smsProvider().sendCode("+919811012345", "012345");
  assert.equal(smsProvider().showsCodeOnScreen, false);
  assert.deepEqual(Object.fromEntries(calls[0]!.url.searchParams), { template_id: "template", mobile: "919811012345", otp: "012345", otp_expiry: "5" });
  assert.equal(new Headers(calls[0]!.init.headers).get("authkey"), "key");
});

test("anything but a clear yes from MSG91 is a failure, and logs no number or code", async () => {
  answerWith('{"type":"error","message":"Invalid mobile 919811012345"}');
  await assert.rejects(smsProvider().sendCode("+919811012345", "012345"), (error: Error) => /Invalid mobile …/.test(error.message) && !/9811/.test(error.message));
  answerWith("<html>busy</html>", 502);
  await assert.rejects(smsProvider().sendCode("+919811012345", "012345"), /MSG91 answered 502/);
});
