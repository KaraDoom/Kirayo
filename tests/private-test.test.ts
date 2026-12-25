import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { closeDatabase, resetDatabase } from "./helpers.ts";
import { requestCode, verifyCode } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";

const PASSWORD = "a long test password";
process.env.SMS_PROVIDER = "private-test";
process.env.TEST_PASSWORD = PASSWORD;

before(resetDatabase);
after(closeDatabase);

test("on an online test site, nobody gets a code without the password", async () => {
  const admin = "+919800000001";
  for (const wrong of [undefined, "", "a long test passwore", "undefined"]) {
    await assert.rejects(requestCode(admin, "10.0.0.1", wrong), /test password/);
  }
  const { rows } = await db().query("select count(*)::int as total from otp_codes");
  assert.equal(rows[0].total, 0);

  const { codeOnScreen } = await requestCode(admin, "10.0.0.1", PASSWORD);
  assert.equal((await verifyCode(admin, codeOnScreen!)).user.is_admin, true);
});
