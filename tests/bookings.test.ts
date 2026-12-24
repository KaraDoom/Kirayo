import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  addLiveListing, addUser, closeDatabase, fillListing, inDays, openEveryDay, requestSlot, resetDatabase,
} from "./helpers.ts";
import type { User } from "../src/lib/auth.ts";
import {
  acceptBooking, blockTime, declineBooking, requestBooking, unblockTime, withdrawRequest,
} from "../src/lib/bookings/manage.ts";
import { getBooking, getCalendar, listGuestBookings, similarSpaces } from "../src/lib/bookings/queries.ts";
import { countAdminBookings, listAdminBookings, replyReminderLink } from "../src/lib/bookings/admin.ts";
import { db } from "../src/lib/db.ts";
import { getManagedListing, searchListings } from "../src/lib/listings/queries.ts";

before(resetDatabase);
after(closeDatabase);

let host: User;
let admin: User;
let guests: User[];
let listing: string;
beforeEach(async () => {
  await db().query("truncate users cascade");
  [host, admin, ...guests] = await Promise.all([addUser(), addUser({ admin: true }), addUser(), addUser(), addUser()]);
  listing = await addLiveListing(host, admin);
});

const status = async (id: string) => (await db().query("select status from bookings where id = $1", [id])).rows[0].status;
const holds = async () => (await db().query("select * from listing_holds")).rows;
const makeOverdue = (id: string, column: "reply_by" | "pay_by") =>
  db().query(`update bookings set ${column} = now() - interval '1 second' where id = $1`, [id]);
const denied = /don't have access/;

test("a request keeps the price the guest saw", async () => {
  const id = await requestSlot(guests[0]!, listing);
  await fillListing(admin, listing, { ...openEveryDay, hourly_price_inr: "9000" });
  const booking = (await getBooking(id, guests[0]!))!;
  assert.equal(booking.total_inr, 2400);
  assert.equal(booking.advance_inr, 720);
  await assert.rejects(requestSlot(guests[1]!, listing), /changed the price/);
});

test("requests that break a rule are refused", async () => {
  const guest = guests[0]!;
  await assert.rejects(requestSlot(guest, listing, { hours: 1 }), /between 2 and 12/);
  await assert.rejects(requestSlot(guest, listing, { people: 5 }), /up to 4 people/);
  await assert.rejects(requestSlot(guest, listing, { start: 725 }), /isn't free/);
  await assert.rejects(requestSlot(guest, listing, { date: inDays(0), start: 0 }), /isn't free/);
  await assert.rejects(requestSlot(guest, listing, { date: inDays(-3) }), /isn't free/);
  await assert.rejects(requestSlot(guest, listing, { purpose: "" }), /what you'll use/);
  await assert.rejects(requestSlot(host, listing), /your own space/);
  await requestSlot(guest, listing);
  await assert.rejects(requestSlot(guest, listing, { start: 13 * 60 }), /already asked/);
});

test("the first accepted request wins and overlapping ones are declined", async () => {
  const [first, second, later] = await Promise.all([
    requestSlot(guests[0]!, listing),
    requestSlot(guests[1]!, listing, { start: 13 * 60 }),
    requestSlot(guests[2]!, listing, { start: 14 * 60 + 30 }),
  ]);
  await assert.rejects(acceptBooking(host, first, false), /checked this slot/);
  await acceptBooking(host, first, true);
  assert.equal(await status(first), "accepted");
  assert.equal(await status(second), "declined");
  assert.equal(await status(later), "requested", "starts when the 30-minute gap ends");
  await acceptBooking(host, later, true);
  await assert.rejects(requestSlot(guests[2]!, listing, { start: 11 * 60 }), /isn't free/);
});

test("accepting two overlapping requests at the same moment holds only one", async () => {
  for (let round = 0; round < 8; round++) {
    const date = inDays(6 + round);
    const ids = await Promise.all(guests.map((guest, index) => requestSlot(guest, listing, { date, start: 600 + index * 30 })));
    const results = await Promise.allSettled(ids.map((id) => acceptBooking(host, id, true)));
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.deepEqual((await Promise.all(ids.map(status))).sort(), ["accepted", "declined", "declined"]);
  }
});

test("the database refuses overlapping holds even without the app's checks", async () => {
  const add = (from: string, to: string) =>
    db().query("insert into listing_holds (listing_id, during) values ($1, tstzrange($2, $3))", [listing, from, to]);
  await add("2027-01-01T10:00Z", "2027-01-01T12:00Z");
  await add("2027-01-01T12:00Z", "2027-01-01T13:00Z");
  await assert.rejects(add("2027-01-01T11:59Z", "2027-01-01T12:30Z"), /listing_holds_no_overlap/);
});

test("an overdue request can't be accepted, and is closed even if no job has run", async () => {
  const id = await requestSlot(guests[0]!, listing);
  await makeOverdue(id, "reply_by");
  await assert.rejects(acceptBooking(host, id, true), /ran out of time/);
  assert.equal(await status(id), "expired");
  assert.deepEqual(await holds(), []);
  const other = await requestSlot(guests[0]!, listing);
  await makeOverdue(other, "reply_by");
  assert.equal((await listGuestBookings(guests[0]!)).find((row) => row.id === other)?.status, "expired");
});

test("an unpaid slot is released in time for the next guest", async () => {
  const first = await requestSlot(guests[0]!, listing);
  await acceptBooking(host, first, true);
  await makeOverdue(first, "pay_by");
  const second = await requestSlot(guests[1]!, listing);
  await acceptBooking(host, second, true);
  assert.equal(await status(first), "released");
  assert.equal(await status(second), "accepted");
});

test("only the right person can act on a booking", async () => {
  const id = await requestSlot(guests[0]!, listing);
  for (const person of [guests[0]!, guests[1]!, admin]) {
    await assert.rejects(acceptBooking(person, id, true), denied);
    await assert.rejects(declineBooking(person, id), denied);
  }
  for (const person of [host, guests[1]!]) await assert.rejects(withdrawRequest(person, id), denied);
  assert.equal(await getBooking(id, guests[1]!), null);
  await declineBooking(host, id);
  await assert.rejects(acceptBooking(host, id, true), /was declined/);
  await assert.rejects(withdrawRequest(guests[0]!, id), /was declined/);
});

test("a listing that isn't live, or whose host is paused, takes no bookings", async () => {
  const id = await requestSlot(guests[0]!, listing);
  await fillListing(host, listing, { hourly_price_inr: "1200" });
  await assert.rejects(requestSlot(guests[1]!, listing), /isn't taking bookings/);
  await assert.rejects(acceptBooking(host, id, true), /has to be live/);
  const other = await addLiveListing(host, admin);
  await db().query("update users set status = 'paused' where id = $1", [host.id]);
  await assert.rejects(requestSlot(guests[1]!, other), /isn't taking bookings/);
  assert.equal((await searchListings({})).total, 0);
});

test("blocked time can't be booked, and turns away waiting requests", async () => {
  const id = await requestSlot(guests[0]!, listing);
  await assert.rejects(blockTime(guests[0]!, listing, inDays(5), 0, 1440, ""), denied);
  await blockTime(host, listing, inDays(5), 13 * 60, 15 * 60, "Repairs");
  assert.equal(await status(id), "declined");
  await assert.rejects(requestSlot(guests[1]!, listing), /isn't free/);
  await assert.rejects(blockTime(host, listing, inDays(5), 14 * 60, 16 * 60, ""), /overlaps/);
  const [entry] = (await getCalendar(host, listing, inDays(5)))!;
  assert.equal(entry?.note, "Repairs");
  assert.equal(await getCalendar(guests[0]!, listing, inDays(5)), null);
  await assert.rejects(unblockTime(guests[0]!, listing, entry!.id), denied);
  await unblockTime(host, listing, entry!.id);
  await requestSlot(guests[1]!, listing);
});

test("a host can't free a booking's hold through the calendar", async () => {
  await acceptBooking(host, await requestSlot(guests[0]!, listing), true);
  const [hold] = await holds();
  await unblockTime(host, listing, hold.id);
  assert.equal((await holds()).length, 1);
});

test("a guest can have ten requests waiting, even when asking all at once", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 12 }, (_, index) => requestSlot(guests[0]!, listing, { date: inDays(10 + index) })),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 10);
});

test("similar spaces are the same type and free for the same slot", async () => {
  const [near, taken] = [await addLiveListing(host, admin), await addLiveListing(host, admin)];
  await addLiveListing(host, admin, { max_people: "1" });
  await blockTime(host, taken, inDays(5), 720, 780, "");
  const id = await requestSlot(guests[0]!, listing);
  await declineBooking(host, id);
  const found = await similarSpaces((await getBooking(id, guests[0]!))!);
  assert.deepEqual(found.map((card) => card.id), [near]);
});

test("searching by date leaves out days with no time left", async () => {
  const date = inDays(5);
  assert.equal((await searchListings({ date })).total, 1);
  await blockTime(host, listing, date, 0, 1440, "");
  assert.equal((await searchListings({ date })).total, 0);
  assert.equal((await searchListings({ date: inDays(6) })).total, 1);
});

test("a wrong listing or booking id is answered, not crashed on", async () => {
  await assert.rejects(requestBooking(guests[0]!, "nope", {} as never), denied);
  await assert.rejects(acceptBooking(host, "nope", true), denied);
  assert.equal(await getBooking("nope", host), null);
  assert.equal(await getManagedListing("nope", host), null);
});

test("only admins see everyone's bookings, with a message ready for the host", async () => {
  await requestSlot(guests[0]!, listing);
  await assert.rejects(listAdminBookings(host, "waiting"), denied);
  await assert.rejects(countAdminBookings(guests[0]!), denied);
  const [row] = await listAdminBookings(admin, "waiting");
  const link = new URL(replyReminderLink(row!));
  assert.equal(link.origin + link.pathname, `https://wa.me/${host.phone.slice(1)}`);
  assert.match(link.searchParams.get("text")!, /accept or decline by .*\/bookings\//);
  assert.equal((await countAdminBookings(admin)).waiting, 1);
});
