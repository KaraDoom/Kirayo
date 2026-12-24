import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { addUser, closeDatabase, resetDatabase } from "./helpers.ts";
import { endSession, requestCode, userForToken, verifyCode } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";

before(resetDatabase);
after(closeDatabase);

const ADMIN = "+919800000001";
let address = 0;
const freshAddress = () => `10.0.0.${address++}`;
const codeFor = async (phone: string) => (await requestCode(phone, freshAddress())).codeOnScreen!;
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const letTimePass = (phone: string, interval: string) =>
  db().query("update otp_codes set created_at = created_at - $2::interval, expires_at = expires_at - $2::interval where phone = $1", [phone, interval]);

test("a code signs a new person in once, and the session can be ended", async () => {
  const phone = "+919811100001";
  const code = await codeFor(phone);
  const { token, user } = await verifyCode(phone, code);
  assert.equal(user.is_admin, false);
  assert.equal((await userForToken(token))?.id, user.id);
  await assert.rejects(verifyCode(phone, code), /expired/);
  await endSession(token);
  assert.equal(await userForToken(token), null);
});

test("codes are never stored as plain text", async () => {
  const phone = "+919811100002";
  const code = await codeFor(phone);
  const { rows } = await db().query("select * from otp_codes where phone = $1", [phone]);
  assert.ok(!Object.values(rows[0]).includes(code));
});

test("a code stops working after five wrong tries or five minutes", async () => {
  const phone = "+919811100003";
  const code = await codeFor(phone);
  for (let attempt = 0; attempt < 5; attempt++) await assert.rejects(verifyCode(phone, wrong(code)), /isn't right/);
  await assert.rejects(verifyCode(phone, code), /expired/);

  const late = "+919811100004";
  const lateCode = await codeFor(late);
  await letTimePass(late, "5 minutes");
  await assert.rejects(verifyCode(late, lateCode), /expired/);
});

test("guesses sent at the same moment all count", async () => {
  const phone = "+919811100005";
  const code = await codeFor(phone);
  await Promise.allSettled(Array.from({ length: 8 }, () => verifyCode(phone, wrong(code))));
  await assert.rejects(verifyCode(phone, code), /expired/);
});

test("code requests are limited per phone and per address", async () => {
  const phone = "+919811100006";
  const both = await Promise.allSettled([codeFor(phone), codeFor(phone)]);
  assert.equal(both.filter((result) => result.status === "fulfilled").length, 1);
  for (let count = 0; count < 4; count++) {
    await letTimePass(phone, "1 minute");
    await codeFor(phone);
  }
  await letTimePass(phone, "1 minute");
  await assert.rejects(codeFor(phone), /Too many/);

  for (let count = 0; count < 20; count++) await requestCode(`+9198222000${String(count).padStart(2, "0")}`, "10.9.9.9");
  await assert.rejects(requestCode("+919822299999", "10.9.9.9"), /Too many/);
});

test("the first admin comes from ADMIN_PHONE, and only while there is none", async () => {
  const first = await verifyCode(ADMIN, await codeFor(ADMIN));
  assert.equal(first.user.is_admin, true);

  await addUser({ admin: true });
  await db().query("update users set is_admin = false where phone = $1", [ADMIN]);
  await letTimePass(ADMIN, "1 minute");
  const again = await verifyCode(ADMIN, await codeFor(ADMIN));
  assert.equal(again.user.is_admin, false);
});

test("paused people can't sign in, and lose their open sessions", async () => {
  const phone = "+919811100007";
  const { token } = await verifyCode(phone, await codeFor(phone));
  await db().query("update users set status = 'paused' where phone = $1", [phone]);
  assert.equal(await userForToken(token), null);
  await letTimePass(phone, "1 minute");
  const code = await codeFor(phone);
  await assert.rejects(verifyCode(phone, code), /paused/);
});
