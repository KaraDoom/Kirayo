import assert from "node:assert/strict";
import { test } from "node:test";
import { form, kitchenFields, podcastFields } from "./helpers.ts";
import { readEnv, siteUrl } from "../src/lib/env.ts";
import { formatInr, formatMinutes, formatTime, isCalendarDate, parsePhone, todayInIndia, weekdayOf } from "../src/lib/format.ts";
import { missingFields, parseListingForm, paymentSchema } from "../src/lib/listings/schema.ts";
import { safePath } from "../src/lib/safe-path.ts";

const goodEnv = { DATABASE_URL: "postgres://x", APP_SECRET: "x".repeat(32), SMS_PROVIDER: "test" };

test("the app refuses the test SMS provider in production", () => {
  assert.equal(readEnv({ ...goodEnv, NODE_ENV: "development" }).SMS_PROVIDER, "test");
  assert.throws(() => readEnv({ ...goodEnv, NODE_ENV: "production" }), /test provider/);
  assert.throws(() => readEnv({ ...goodEnv, SMS_PROVIDER: undefined, NODE_ENV: "production" }), /SMS_PROVIDER/);
  assert.throws(() => readEnv({ ...goodEnv, APP_SECRET: "short" }), /APP_SECRET/);
});

test("phone numbers are read in the usual formats", () => {
  for (const input of ["9811012345", "09811012345", "+91 98110 12345", "919811012345", "98110-12345"]) {
    assert.equal(parsePhone(input), "+919811012345", input);
  }
  for (const input of ["", "12345", "5811012345", "+1 415 555 0100", "98110123456"]) assert.equal(parsePhone(input), null, input);
});

test("times are shown in India and dates keep their day", () => {
  const lateEveningUtc = new Date("2026-12-24T19:00:00Z");
  assert.equal(todayInIndia(lateEveningUtc), "2026-12-25");
  assert.match(formatTime(lateEveningUtc), /25 Dec 2026.*12:30/);
  assert.equal(weekdayOf("2026-12-25"), 5);
  assert.equal(isCalendarDate("2026-02-30"), false);
  assert.equal(formatMinutes(0), "12 am");
  assert.equal(formatMinutes(750), "12:30 pm");
  assert.equal(formatInr(120000), "₹1,20,000");
});

test("sign-in never sends people to another site", () => {
  assert.equal(safePath("/host?x=1"), "/host?x=1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/a/..//evil.example", "javascript:alert(1)", undefined]) {
    assert.equal(safePath(bad), "/", String(bad));
  }
});

test("a full listing form is accepted and money stays whole", () => {
  const parsed = parseListingForm("podcast", form(podcastFields));
  assert.ok(parsed.ok);
  assert.equal(parsed.data.hourly_price_inr, 1200);
  assert.equal(parsed.data.security_deposit_inr, 0);
  assert.deepEqual(parsed.data.hours, [{ weekday: 1, opens_min: 600, closes_min: 1200 }]);
  const decimal = parseListingForm("podcast", form({ ...podcastFields, hourly_price_inr: "99.50" }));
  assert.ok(!decimal.ok && decimal.errors.hourly_price_inr);
});

test("a half-filled draft can be saved, and says what is missing", () => {
  const parsed = parseListingForm("kitchen", form({ title: "New kitchen", area: "okhla" }));
  assert.ok(parsed.ok);
  const missing = missingFields({
    ...parsed.data, type: "kitchen", photo_count: 0, has_address: false, has_payment_details: false,
  });
  for (const label of ["hourly price", "gas or induction", "open hours", "UPI details", "at least 3 photos"]) assert.ok(missing.includes(label), label);
  assert.ok(!missing.includes("mics"));
});

test("kitchen deposits stop at the limit, and podcast rooms have none", () => {
  assert.ok(parseListingForm("kitchen", form(kitchenFields)).ok);
  const tooMuch = parseListingForm("kitchen", form({ ...kitchenFields, security_deposit_inr: "2001" }));
  assert.ok(!tooMuch.ok && tooMuch.errors.security_deposit_inr);
  const podcast = parseListingForm("podcast", form({ ...podcastFields, security_deposit_inr: "500" }));
  assert.ok(podcast.ok && podcast.data.security_deposit_inr === 0);
});

test("bad hours, charges and Aadhaar-like numbers are refused", () => {
  const parsed = parseListingForm(
    "podcast",
    form({
      ...podcastFields, opens_1: "1200", closes_1: "600", charge_label_0: "Editor", charge_amount_0: "",
      charge_unit_0: "hour", house_rules: "ID 2345 6789 0123",
    }),
  );
  assert.ok(!parsed.ok);
  assert.deepEqual(Object.keys(parsed.errors).sort(), ["charge_0", "hours_1", "house_rules"]);
});

test("UPI IDs are checked", () => {
  assert.ok(paymentSchema.safeParse({ upi_id: "name.1@okbank", upi_name: "A Name" }).success);
  assert.ok(!paymentSchema.safeParse({ upi_id: "name@example.com", upi_name: "A Name" }).success);
});

test("an online test site needs a long password, and Netlify's database is found", () => {
  const online = { ...goodEnv, SMS_PROVIDER: "private-test", NODE_ENV: "production" };
  assert.throws(() => readEnv(online), /TEST_PASSWORD/);
  assert.throws(() => readEnv({ ...online, TEST_PASSWORD: "short" }), /TEST_PASSWORD/);
  assert.equal(readEnv({ ...online, TEST_PASSWORD: "x".repeat(16) }).SMS_PROVIDER, "private-test");
  const { DATABASE_URL, ...rest } = goodEnv;
  assert.equal(readEnv({ ...rest, NETLIFY_DB_URL: DATABASE_URL }).DATABASE_URL, DATABASE_URL);
  assert.throws(() => readEnv(rest), /DATABASE_URL is required/);
});

test("the admin's number can be typed the usual ways", () => {
  const admin = (ADMIN_PHONE?: string) => readEnv({ ...goodEnv, ADMIN_PHONE }).ADMIN_PHONE;
  for (const typed of ["+919800000000", "9800000000", "+91 98000 00000", " 919800000000 "]) assert.equal(admin(typed), "+919800000000", typed);
  assert.equal(admin(""), "");
  assert.equal(admin(), undefined);
  assert.throws(() => admin("CHANGE_ME"), /ADMIN_PHONE must be an Indian mobile number/);
});

test("a real site can text codes through MSG91 once its key and template are set", () => {
  const real = { ...goodEnv, NODE_ENV: "production", SMS_PROVIDER: "msg91", EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k", EMAIL_FROM: "a@example.com" };
  assert.throws(() => readEnv(real), /MSG91_AUTH_KEY[\s\S]*MSG91_TEMPLATE_ID/);
  assert.equal(readEnv({ ...real, MSG91_AUTH_KEY: "k", MSG91_TEMPLATE_ID: "t" }).SMS_PROVIDER, "msg91");
});

test("a real site needs a real email provider", () => {
  const real = { ...goodEnv, NODE_ENV: "production" };
  assert.throws(() => readEnv(real), /EMAIL_PROVIDER must be a real provider/);
  assert.throws(() => readEnv({ ...real, EMAIL_PROVIDER: "test" }), /EMAIL_PROVIDER must be a real provider/);
  assert.throws(() => readEnv({ ...goodEnv, EMAIL_PROVIDER: "resend" }), /RESEND_API_KEY[\s\S]*EMAIL_FROM/);
  assert.equal(readEnv({ ...goodEnv, EMAIL_PROVIDER: "" }).EMAIL_PROVIDER, undefined);
});

test("links in emails point at the site they came from", () => {
  const vercel = { VERCEL_PROJECT_PRODUCTION_URL: "site.example", VERCEL_BRANCH_URL: "branch.example", VERCEL_URL: "one.example" };
  assert.equal(siteUrl({ ...vercel, VERCEL_ENV: "production" }), "https://site.example");
  assert.equal(siteUrl({ ...vercel, VERCEL_ENV: "preview" }), "https://branch.example");
  assert.equal(siteUrl({ ...vercel, VERCEL_ENV: "production", APP_URL: "https://own.example/" }), "https://own.example");
  assert.equal(siteUrl({ URL: "https://netlify.example" }), "https://netlify.example");
  assert.equal(siteUrl({}), "http://localhost:3000");
});
