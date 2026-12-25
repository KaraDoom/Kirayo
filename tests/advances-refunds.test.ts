import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  addLiveListing, addUser, closeDatabase, fillListing, requestSlot, resetDatabase, SECRET_ADDRESS, SECRET_UPI, startIn,
} from "./helpers.ts";
import type { User } from "../src/lib/auth.ts";
import { listAdminBookings, listBookingEvents } from "../src/lib/bookings/admin.ts";
import { acceptBooking, declineBooking } from "../src/lib/bookings/manage.ts";
import { countHostWork, getBooking, listGuestBookings, privateFieldsFor, type Role } from "../src/lib/bookings/queries.ts";
import { refundIfGuestCancels } from "../src/lib/bookings/rules.ts";
import { bookingStatuses, type BookingStatus, type RefundStatus } from "../src/lib/bookings/status.ts";
import {
  adminConfirmAdvance, adminReleaseSlot, cancelAsGuest, cancelAsHost, confirmAdvance, markAdvancePaid, markNoShow,
  markNotAsListed, markRefundReceived, markRefundSent, reportAdvanceMissing, reportRefundMissing, waiveRefund,
} from "../src/lib/bookings/steps.ts";
import { db } from "../src/lib/db.ts";
import { resumeListing } from "../src/lib/listings/admin.ts";
import { getListing, getManagedListing } from "../src/lib/listings/queries.ts";
import { savePaymentDetails } from "../src/lib/listings/manage.ts";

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

const row = async (id: string) => (await db().query("select * from bookings where id = $1", [id])).rows[0];
const held = async () => (await db().query("select 1 from listing_holds")).rowCount;
const denied = /don't have access/;

async function reach(status: "accepted" | "advance_marked" | "confirmed", changes = {}) {
  const id = await requestSlot(guest, listing, changes);
  await acceptBooking(host, id, true);
  if (status !== "accepted") await markAdvancePaid(guest, id, "UTR 1234 5678");
  if (status === "confirmed") await confirmAdvance(host, id);
  return id;
}

test("refund amounts at each limit", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const refund = (hours: number, seconds = 0, advance = 1001) =>
    refundIfGuestCancels(advance, new Date(now.getTime() + hours * 3_600_000 + seconds * 1000), now);
  assert.equal(refund(100), 1001);
  assert.equal(refund(48), 1001);
  assert.equal(refund(48, -1), 501, "half, rounded up for the guest");
  assert.equal(refund(24), 501);
  assert.equal(refund(24, -1), 0);
  assert.equal(refund(0), 0);
  assert.equal(refund(30, 0, 720), 360);
});

test("a booking is confirmed only by the host confirming the advance", async () => {
  const id = await reach("accepted");
  await assert.rejects(confirmAdvance(host, id), /moved on/);
  for (const person of [host, other, admin]) await assert.rejects(markAdvancePaid(person, id, ""), denied);
  await assert.rejects(markAdvancePaid(guest, id, "<script>"), /reference number/);
  await markAdvancePaid(guest, id, "UTR 1234");
  for (const person of [guest, other, admin]) await assert.rejects(confirmAdvance(person, id), denied);
  await confirmAdvance(host, id);
  assert.equal((await row(id)).status, "confirmed");
  await assert.rejects(confirmAdvance(host, id), /moved on/);
});

test("an advance can't be marked as paid after its deadline", async () => {
  const id = await reach("accepted");
  await db().query("update bookings set pay_by = now() - interval '1 second' where id = $1", [id]);
  await assert.rejects(markAdvancePaid(guest, id, ""), /was released/);
  assert.equal((await row(id)).status, "released");
  assert.equal(await held(), 0);
});

test("a marked advance keeps the hold past the payment deadline, and is flagged after 12 hours", async () => {
  const id = await reach("advance_marked");
  await db().query("update bookings set pay_by = now() - interval '11 hours', advance_marked_at = now() - interval '11 hours'");
  assert.equal((await listGuestBookings(guest))[0]!.status, "advance_marked");
  assert.equal(await held(), 1);
  assert.equal((await listAdminBookings(admin, "advances")).length, 0);
  await db().query("update bookings set advance_marked_at = now() - interval '12 hours'");
  assert.equal((await listAdminBookings(admin, "advances"))[0]!.id, id);
});

test("a host's report that the advance is missing goes to an admin, who decides", async () => {
  const id = await reach("advance_marked");
  await assert.rejects(reportAdvanceMissing(guest, id), denied);
  await reportAdvanceMissing(host, id);
  assert.equal((await listAdminBookings(admin, "advances"))[0]!.id, id);
  await assert.rejects(adminReleaseSlot(host, id, "I want to"), denied);
  await assert.rejects(adminReleaseSlot(admin, id, ""), /Say why/);
  await adminReleaseSlot(admin, id, "The bank shows no payment");
  assert.equal((await row(id)).status, "released");
  assert.equal(await held(), 0);

  const second = await reach("advance_marked");
  await adminConfirmAdvance(admin, second, "Saw the bank statement");
  assert.equal((await row(second)).status, "confirmed");
  await assert.rejects(listBookingEvents(guest, second), denied);
  assert.deepEqual((await listBookingEvents(admin, second)).map((event) => event.event), ["requested", "accepted", "advance_marked", "confirmed"]);
});

test("a guest who cancels is owed what the rules say", async () => {
  for (const [hours, refund] of [[72, 720], [30, 360], [5, 0]] as const) {
    const id = await reach("confirmed");
    await startIn(id, hours);
    await assert.rejects(cancelAsGuest(other, id, refund), denied);
    await cancelAsGuest(guest, id, refund);
    const booking = await row(id);
    assert.equal(booking.status, "guest_cancelled");
    assert.equal(booking.refund_inr, refund);
    assert.equal(booking.refund_status, refund ? "due" : "none");
    if (refund) assert.ok(Math.abs(booking.refund_due_by - Date.now() - 24 * 3_600_000) < 60_000);
    assert.equal(await held(), 0, "the slot is free again");
  }
});

test("a guest never cancels for less than they were shown", async () => {
  const id = await reach("confirmed");
  await startIn(id, 47.9);
  await assert.rejects(cancelAsGuest(guest, id, 720), /refund for cancelling now is ₹360/);
  assert.equal((await row(id)).status, "confirmed");
  await startIn(id, -0.5);
  await assert.rejects(cancelAsGuest(guest, id, 0), /already started/);
});

test("nothing is owed when no advance was marked as paid", async () => {
  await cancelAsGuest(guest, await reach("accepted"), 0);
  const id = await reach("accepted");
  await cancelAsHost(host, id, "Pipe burst");
  assert.equal((await row(id)).refund_status, "none");
});

test("a host who cancels owes the whole advance, however late", async () => {
  const id = await reach("confirmed");
  await startIn(id, 1);
  await assert.rejects(cancelAsHost(guest, id, "Pretending"), denied);
  await assert.rejects(cancelAsHost(host, id, ""), /Tell the guest why/);
  await cancelAsHost(host, id, "Power cut in the building");
  const seen = (await getBooking(id, guest))!;
  assert.equal(seen.refund_inr, 720);
  assert.equal(seen.close_note, "Power cut in the building");
});

test("two host cancellations pause the listing until an admin resumes it", async () => {
  await declineBooking(host, await requestSlot(guest, listing));
  await cancelAsHost(host, await reach("accepted"), "Double booked");
  assert.equal((await getListing(listing, null))?.status, "live", "declining doesn't count");
  const waiting = await requestSlot(other, listing, { start: 0 });
  await cancelAsHost(host, await reach("confirmed"), "Double booked again");
  assert.equal(await getListing(listing, null), null);
  assert.equal((await row(waiting)).status, "declined");
  await assert.rejects(requestSlot(other, listing), /isn't taking bookings/);
  await assert.rejects(fillListing(host, listing), /paused/);
  await assert.rejects(resumeListing(host, listing), denied);
  await resumeListing(admin, listing);
  assert.equal((await getListing(listing, null))?.status, "live");
  await cancelAsHost(host, await reach("accepted"), "One more");
  assert.equal((await getListing(listing, null))?.status, "live", "the count started again");
});

test("a paused listing with a failed check goes back to approval, not live", async () => {
  await cancelAsHost(host, await reach("accepted"), "First");
  await cancelAsHost(host, await reach("accepted"), "Second");
  await db().query("delete from listing_checks where check_key = 'id_seen'");
  await resumeListing(admin, listing);
  assert.equal((await getManagedListing(listing, host))!.status, "pending");
});

test("a no-show can be marked from 30 minutes after the start, and the host keeps the advance", async () => {
  const id = await reach("confirmed");
  await startIn(id, -29 / 60);
  await assert.rejects(markNoShow(host, id), /You can mark this from/);
  await startIn(id, -31 / 60);
  await assert.rejects(markNoShow(guest, id), denied);
  await markNoShow(host, id);
  assert.deepEqual([(await row(id)).status, (await row(id)).refund_status], ["no_show", "none"]);
  await assert.rejects(markNotAsListed(host, id, "Wrong room"), denied);
  await markNotAsListed(admin, id, "The guest showed photos of a different room");
  assert.deepEqual([(await row(id)).status, (await row(id)).refund_inr], ["not_as_listed", 720]);
});

test("a refund is tracked from owed to sent to received", async () => {
  const id = await reach("confirmed");
  await cancelAsGuest(guest, id, 720);
  assert.equal((await listAdminBookings(admin, "refunds")).length, 1);
  await assert.rejects(markRefundSent(guest, id, ""), denied);
  await assert.rejects(markRefundReceived(host, id), denied);
  await assert.rejects(reportRefundMissing(guest, id), /moved on/);
  await markRefundSent(host, id, "REF12345");
  await assert.rejects(markRefundSent(host, id, "REF12345"), /moved on/);
  await reportRefundMissing(guest, id);
  assert.equal((await row(id)).refund_status, "due");
  await markRefundSent(host, id, "REF67890");
  await markRefundReceived(guest, id);
  assert.equal((await row(id)).refund_status, "received");
  assert.equal((await listAdminBookings(admin, "refunds")).length, 0);
  await assert.rejects(waiveRefund(admin, id, "Too late"), /moved on/);
});

test("an admin can close a refund that isn't owed", async () => {
  const id = await reach("advance_marked");
  await cancelAsGuest(guest, id, 720);
  await assert.rejects(waiveRefund(host, id, "Never arrived"), denied);
  await waiveRefund(admin, id, "The advance never arrived");
  assert.equal((await row(id)).refund_status, "waived");
  assert.equal((await getBooking(id, guest))!.close_note, null, "the note stays with admins");
});

test("cancelling and confirming at the same moment leaves one clear result", async () => {
  for (let round = 0; round < 6; round++) {
    const id = await reach("advance_marked", { start: 60 });
    await Promise.allSettled([confirmAdvance(host, id), cancelAsGuest(guest, id, 720), reportAdvanceMissing(host, id)]);
    const booking = await row(id);
    assert.equal(booking.status, "guest_cancelled");
    assert.equal(booking.refund_inr, 720);
    assert.equal(await held(), 0);
  }
});

test("the guest sees UPI details and the address only when they should", async () => {
  const everything = {
    guest_id: "g", host_id: "h", guest_phone: "guest-phone", host_phone: "host-phone", upi_id: "upi", upi_name: "name",
    address: "address", landmark: null, pin_code: "pin",
  };
  const see = (role: Role, status: BookingStatus, refund: RefundStatus = "none") => {
    const seen = privateFieldsFor(role, status, refund, everything);
    return [seen.payment && "upi", seen.address && "address", seen.guest_phone && "guest phone", seen.host_phone && "host phone"].filter(Boolean);
  };
  const guestSees: Partial<Record<BookingStatus, string[]>> = {
    accepted: ["upi"],
    advance_marked: ["upi"],
    confirmed: ["upi", "address", "host phone"],
    completed: ["address", "host phone"],
  };
  for (const status of Object.keys(bookingStatuses) as BookingStatus[]) {
    assert.deepEqual(see("guest", status), guestSees[status] ?? [], `guest, ${status}`);
    const settled = status === "confirmed" || status === "completed";
    assert.deepEqual(see("host", status), settled ? ["upi", "address", "guest phone"] : ["upi", "address"], `host, ${status}`);
  }
  assert.deepEqual(see("guest", "host_cancelled", "due"), ["host phone"]);
  assert.deepEqual(see("host", "host_cancelled", "sent"), ["upi", "address", "guest phone"]);
  assert.deepEqual(see("guest", "host_cancelled", "received"), []);
});

test("no private detail reaches the wrong person at any step", async () => {
  const id = await requestSlot(guest, listing);
  const guestSees = async () => JSON.stringify([await getBooking(id, guest), await listGuestBookings(guest)]);
  const check = async (upi: boolean, address: boolean) => {
    const text = await guestSees();
    assert.equal(text.includes(SECRET_UPI), upi);
    assert.equal(text.includes(SECRET_ADDRESS), address);
    assert.equal(text.includes(host.phone), address);
    assert.equal(await getBooking(id, other), null);
  };
  await check(false, false);
  await acceptBooking(host, id, true);
  await check(true, false);
  await markAdvancePaid(guest, id, "");
  await check(true, false);
  await confirmAdvance(host, id);
  await check(true, true);
  await startIn(id, 5);
  await cancelAsGuest(guest, id, 0);
  await check(false, false);
});

test("a UPI change after accepting doesn't redirect the guest's payment", async () => {
  const id = await reach("accepted");
  await savePaymentDetails(host, listing, { upi_id: "changed@bank", upi_name: "Someone Else" });
  assert.equal((await getBooking(id, guest))!.payment!.upi_id, SECRET_UPI);
});

test("a host sees how much is waiting for them, and nobody else's", async () => {
  const work = async (person: User) => {
    const { waiting, advances, refunds } = await countHostWork(person);
    return [waiting, advances, refunds];
  };
  const id = await requestSlot(guest, listing);
  assert.deepEqual(await work(host), [1, 0, 0]);
  await acceptBooking(host, id, true);
  assert.deepEqual(await work(host), [0, 0, 0]);
  await markAdvancePaid(guest, id, "UTR 1234 5678");
  assert.deepEqual(await work(host), [0, 1, 0]);
  await confirmAdvance(host, id);
  await cancelAsHost(host, id, "The power is out");
  assert.deepEqual(await work(host), [0, 0, 1]);
  assert.deepEqual(await work(guest), [0, 0, 0]);
});
