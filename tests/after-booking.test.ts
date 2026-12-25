import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  addLiveListing, addUser, closeDatabase, completedBooking, confirmedBooking, photo, requestSlot, resetDatabase, startIn,
} from "./helpers.ts";
import { requestCode, userForToken, verifyCode, type User } from "../src/lib/auth.ts";
import { countAdminBookings, listAdminBookings, listUserBookings } from "../src/lib/bookings/admin.ts";
import { adminComplete, confirmItHappened, markNotAsListed } from "../src/lib/bookings/steps.ts";
import { db } from "../src/lib/db.ts";
import { addFeesDue, getHostPlan, listFees, recordFee } from "../src/lib/fees.ts";
import { todayInIndia } from "../src/lib/format.ts";
import { addDays, indiaDate } from "../src/lib/india-time.ts";
import { getListing } from "../src/lib/listings/queries.ts";
import { getAdminWork } from "../src/lib/overview.ts";
import {
  addReportPhoto, assertCanAddReportPhoto, closeReport, getReportPhoto, listOwnReports, listReports, reportBooking, reportDamage, reportListing,
} from "../src/lib/reports.ts";
import { listAllReviews, listReviews, setReviewHidden, writeReview } from "../src/lib/reviews.ts";
import { actOnUser, getUserDetail, listUsers, listWarnings } from "../src/lib/users.ts";

before(resetDatabase);
after(closeDatabase);

let host: User;
let admin: User;
let guest: User;
let other: User;
let listing: string;
beforeEach(async () => {
  await db().query("truncate users cascade");
  [host, admin, guest, other] = (await Promise.all([addUser(), addUser({ admin: true }), addUser(), addUser()])) as [User, User, User, User];
  listing = await addLiveListing(host, admin);
});

const status = async (id: string) => (await db().query("select status from bookings where id = $1", [id])).rows[0].status;
const denied = /don't have access/;

test("a booking is completed by the guest's yes or an admin, and only after it ends", async () => {
  const id = await confirmedBooking(host, guest, listing);
  await startIn(id, -1);
  await assert.rejects(confirmItHappened(guest, id), /isn't over/);
  assert.equal((await countAdminBookings(admin)).outcomes, 0);
  await startIn(id, -3);
  assert.equal((await listAdminBookings(admin, "outcomes"))[0]!.id, id);
  for (const person of [host, other, admin]) await assert.rejects(confirmItHappened(person, id), denied);
  await assert.rejects(adminComplete(host, id, "It did"), denied);
  await confirmItHappened(guest, id);
  assert.equal(await status(id), "completed");

  const second = await confirmedBooking(host, guest, listing);
  await startIn(second, -30);
  await adminComplete(admin, second, "Both sides said so on the phone");
  assert.equal(await status(second), "completed");
});

test("only the guest of a completed booking can review it, once", async () => {
  const open = await confirmedBooking(host, guest, listing);
  await assert.rejects(writeReview(guest, open, 5, "Great room"), /moved on/);
  await startIn(open, -3);
  await confirmItHappened(guest, open);
  for (const person of [host, other, admin]) await assert.rejects(writeReview(person, open, 5, "Great room"), denied);
  await assert.rejects(writeReview(guest, open, 6, "Great room"), /1 to 5/);
  await assert.rejects(writeReview(guest, open, 4, ""), /what the space was like/);
  await db().query("update users set name = 'Asha Verma' where id = $1", [guest.id]);
  await Promise.allSettled([writeReview(guest, open, 4, "Quiet and clean"), writeReview(guest, open, 1, "Changed my mind")]);
  const reviews = await listReviews(listing);
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0]!.first_name, "Asha", "the surname stays private");
  await assert.rejects(setReviewHidden(host, reviews[0]!.id, true), denied);
  await assert.rejects(listAllReviews(host), denied);
  await setReviewHidden(admin, reviews[0]!.id, true);
  assert.deepEqual(await listReviews(listing), []);
  await setReviewHidden(admin, reviews[0]!.id, false);
  assert.equal((await listReviews(listing)).length, 1);
});

test("a listing can be reported, once at a time", async () => {
  await assert.rejects(reportListing(guest, listing, "made_up", "The photos are old"), /Choose what's wrong/);
  await reportListing(guest, listing, "wrong_details", "The photos are old");
  await assert.rejects(reportListing(guest, listing, "unsafe", "Loose wires"), /already reported/);
  await assert.rejects(listReports(host, true), denied);
  const [report] = await listReports(admin, true);
  await assert.rejects(closeReport(host, report!.id, "All fine"), denied);
  await closeReport(admin, report!.id, "The host replaced the photos");
  await assert.rejects(closeReport(admin, report!.id, "Again"), /already closed/);
  await reportListing(guest, listing, "unsafe", "Loose wires");
});

test("only the two sides can report a booking, and neither sees the other's report", async () => {
  const id = await confirmedBooking(host, guest, listing);
  await assert.rejects(reportBooking(other, id, "other", "Let me in"), denied);
  await assert.rejects(reportBooking(host, id, "not_as_listed", "Wrong side"), /Choose what's wrong/);
  await reportBooking(guest, id, "not_as_listed", "There was no camera");
  await reportBooking(host, id, "guest", "They were rude");
  assert.deepEqual((await listOwnReports(guest, id)).map((report) => report.details), ["There was no camera"]);
  assert.deepEqual((await listOwnReports(host, id)).map((report) => report.details), ["They were rude"]);
  assert.deepEqual(await listOwnReports(other, id), []);
});

test("damage can be reported by the host until 24 hours after the end", async () => {
  const id = await confirmedBooking(host, guest, listing);
  await assert.rejects(reportDamage(host, id, "Broken mic"), /hasn't started/);
  await startIn(id, -2 - 24.1);
  await assert.rejects(reportDamage(host, id, "Broken mic"), /within 24 hours/);
  await startIn(id, -2 - 23.9);
  await assert.rejects(reportDamage(guest, id, "Broken mic"), denied);
  const report = await reportDamage(host, id, "Broken mic");
  await assert.rejects(reportDamage(host, id, "Another"), /already reported/);

  await assert.rejects(assertCanAddReportPhoto(guest, report), denied);
  await assert.rejects(addReportPhoto(guest, report, photo), denied);
  const added = await Promise.allSettled(Array.from({ length: 8 }, () => addReportPhoto(host, report, photo)));
  assert.equal(added.filter((result) => result.status === "fulfilled").length, 6);
  const photoId = (await listOwnReports(host, id))[0]!.photos[0]!;
  assert.ok(await getReportPhoto(host, photoId, "large"));
  assert.ok(await getReportPhoto(admin, photoId, "small"));
  assert.equal(await getReportPhoto(guest, photoId, "large"), null);
  await closeReport(admin, report, "We spoke to the guest");
  await assert.rejects(addReportPhoto(host, report, photo), denied);
});

test("the monthly fee starts on the day of the second completed booking", async () => {
  await completedBooking(host, guest, listing);
  assert.deepEqual(await getHostPlan(host), { completed: 1, fees: [] });
  await completedBooking(host, other, listing);
  await Promise.all([addFeesDue(), addFeesDue(), addFeesDue(host.id)]);
  const { completed, fees } = await getHostPlan(host);
  assert.equal(completed, 2);
  assert.equal(fees.length, 1);
  assert.equal(fees[0]!.period_start, todayInIndia());
  assert.equal(fees[0]!.amount_inr, 999);
  assert.equal(fees[0]!.status, "due");
});

test("fees repeat monthly without drifting from the first day", async () => {
  await completedBooking(host, guest, listing);
  await completedBooking(host, guest, listing);
  await db().query("insert into host_fees (host_id, period_start, period_end, amount_inr) values ($1, '2026-08-31', '2026-09-29', 999)", [host.id]);
  const starts = (await getHostPlan(host)).fees.map((fee) => [fee.period_start, fee.period_end]).reverse().slice(0, 4);
  assert.deepEqual(starts, [["2026-08-31", "2026-09-29"], ["2026-09-30", "2026-10-30"], ["2026-10-31", "2026-11-29"], ["2026-11-30", "2026-12-30"]]);
});

test("a host with nothing live isn't charged for new months", async () => {
  await completedBooking(host, guest, listing);
  await completedBooking(host, guest, listing);
  await db().query("update listings set status = 'paused'");
  assert.equal((await getHostPlan(host)).fees.length, 0);
});

test("only an admin records a fee, once", async () => {
  await completedBooking(host, guest, listing);
  await completedBooking(host, guest, listing);
  await assert.rejects(listFees(host, true), denied);
  const [fee] = await listFees(admin, true);
  const paid = (paidOn: string) => ({ status: "paid", paidOn }) as const;
  await assert.rejects(recordFee(host, fee!.id, paid(todayInIndia())), denied);
  await assert.rejects(recordFee(admin, fee!.id, paid(addDays(indiaDate(new Date()), 1))), /future/);
  await assert.rejects(recordFee(admin, fee!.id, { status: "waived", note: "" }), /Say why/);
  await recordFee(admin, fee!.id, paid(todayInIndia()));
  await assert.rejects(recordFee(admin, fee!.id, { status: "waived", note: "Goodwill" }), /already recorded/);
  assert.equal((await listFees(admin, true)).length, 0);
  assert.equal((await listFees(admin, false))[0]!.paid_on, todayInIndia());
});

test("a booking found not as listed no longer counts towards the fee", async () => {
  await completedBooking(host, guest, listing);
  const second = await completedBooking(host, guest, listing);
  await markNotAsListed(admin, second, "Wrong room");
  assert.deepEqual(await getHostPlan(host), { completed: 1, fees: [] });
});

test("only admins see and act on people, and never on another admin", async () => {
  await assert.rejects(listUsers(host, ""), denied);
  await assert.rejects(getUserDetail(guest, host.id), denied);
  await assert.rejects(listUserBookings(guest, host.id), denied);
  await assert.rejects(actOnUser(host, guest.id, "remove", "No reason"), denied);
  await assert.rejects(actOnUser(admin, admin.id, "remove", "Oops"), /Admins can't/);
  await assert.rejects(actOnUser(admin, guest.id, "warn", ""), /Say why/);
  await actOnUser(admin, guest.id, "warn", "Please arrive on time");
  assert.equal((await listWarnings(guest))[0]!.note, "Please arrive on time");
  assert.equal((await listUsers(admin, guest.phone.slice(-6)))[0]!.warnings, 1);
});

test("pausing a host hides their spaces, closes waiting requests and signs them out", async () => {
  const waiting = await requestSlot(guest, listing);
  const confirmed = await confirmedBooking(host, other, await addLiveListing(host, admin));
  const { codeOnScreen } = await requestCode(host.phone, "1.1.1.1");
  const { token } = await verifyCode(host.phone, codeOnScreen!);
  await actOnUser(admin, host.id, "pause", "Several complaints");
  assert.equal(await userForToken(token), null);
  assert.equal(await status(waiting), "declined");
  assert.equal(await status(confirmed), "confirmed", "money has moved, so an admin settles it");
  assert.equal(await getListing(listing, null), null);
  await assert.rejects(actOnUser(admin, host.id, "pause", "Again"), /already paused/);
  await actOnUser(admin, host.id, "restore", "Sorted out");
  assert.ok(await getListing(listing, null));
});

test("a removed guest's requests are withdrawn and they can't send more", async () => {
  const waiting = await requestSlot(guest, listing);
  await actOnUser(admin, guest.id, "remove", "Fake payments");
  assert.equal(await status(waiting), "withdrawn");
  await assert.rejects(requestSlot(guest, listing), denied);
  const { codeOnScreen } = await requestCode(guest.phone, "1.1.1.2");
  await assert.rejects(verifyCode(guest.phone, codeOnScreen!), /paused|removed|Contact Kirayo/);
});

test("the overview counts what is waiting", async () => {
  await requestSlot(guest, listing);
  await reportListing(guest, listing, "other", "Something odd");
  await assert.rejects(getAdminWork(host), denied);
  const work = await getAdminWork(admin);
  assert.deepEqual([work.bookings.waiting, work.reports, work.fees, work.listings.live], [1, 1, 0, 1]);
});
