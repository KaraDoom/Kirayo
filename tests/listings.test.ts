import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  addPendingListing, addUser, closeDatabase, fillListing, photo, resetDatabase, SECRET_ADDRESS, SECRET_UPI,
} from "./helpers.ts";
import type { User } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";
import { weekdayOf } from "../src/lib/format.ts";
import { addDays, indiaDate } from "../src/lib/india-time.ts";
import { approveListing, getReview, listForReview, requestChanges, saveChecks } from "../src/lib/listings/admin.ts";
import * as manage from "../src/lib/listings/manage.ts";
import { getListing, getManagedListing, getPhoto, listHostListings, searchListings } from "../src/lib/listings/queries.ts";

before(resetDatabase);
after(closeDatabase);

let host: User;
let stranger: User;
let admin: User;
beforeEach(async () => {
  await db().query("truncate users cascade");
  [host, stranger, admin] = await Promise.all([addUser(), addUser(), addUser({ admin: true })]);
});

const denied = /don't have access/;
const allPassed = {
  phone_verified: true, id_seen: true, right_to_rent_seen: true, upi_name_matches: true, space_visited: true,
};
const managed = async (id: string) => (await getManagedListing(id, admin))!;
const status = async (id: string) => (await managed(id)).status;
const tick = async (id: string, changes = {}) =>
  saveChecks(admin, id, { ...allPassed, ...changes }, "2026-12-01", (await managed(id)).version);

async function addLiveListing(changes: Record<string, string> = {}) {
  const id = await addPendingListing(host, changes);
  await tick(id);
  await approveListing(admin, id, (await managed(id)).version);
  return id;
}

test("the address and UPI details never reach the public, a guest or another host", async () => {
  const id = await addLiveListing();
  for (const viewer of [null, stranger, host, admin]) {
    const seen = JSON.stringify([await getListing(id, viewer), await searchListings({})]);
    for (const secret of [SECRET_ADDRESS, SECRET_UPI, "Near the park", "110017", "Test Host", host.phone]) {
      assert.ok(!seen.includes(secret), secret);
    }
  }
  assert.equal(await getManagedListing(id, stranger), null);
  assert.equal((await getManagedListing(id, host))?.address, SECRET_ADDRESS);
  assert.equal((await getManagedListing(id, admin))?.upi_id, SECRET_UPI);
});

test("a listing and its photos stay hidden until it is live", async () => {
  const id = await addPendingListing(host);
  const photoId = (await managed(id)).photos[0]!.id;
  assert.equal(await getListing(id, null), null);
  assert.equal(await getListing(id, stranger), null);
  assert.equal(await getPhoto(photoId, "small", async () => stranger), null);
  assert.ok(await getListing(id, host));
  assert.equal((await getPhoto(photoId, "small", async () => host))?.isPublic, false);
  assert.equal((await searchListings({})).total, 0);

  await tick(id);
  await approveListing(admin, id, (await managed(id)).version);
  assert.ok(await getListing(id, null));
  assert.equal((await getPhoto(photoId, "small", async () => null))?.isPublic, true);
  assert.equal((await searchListings({})).total, 1);
});

test("only the host or an admin can change a listing", async () => {
  const id = await addPendingListing(host);
  const photoId = (await managed(id)).photos[0]!.id;
  await assert.rejects(fillListing(stranger, id), denied);
  await assert.rejects(manage.addPhoto(stranger, id, photo), denied);
  await assert.rejects(manage.removePhoto(stranger, id, photoId), denied);
  await assert.rejects(manage.makeCoverPhoto(stranger, id, photoId), denied);
  await assert.rejects(manage.savePaymentDetails(stranger, id, { upi_id: "thief@bank", upi_name: "Thief" }), denied);
  await assert.rejects(manage.submitListing(stranger, id), denied);
  assert.equal((await managed(id)).upi_id, SECRET_UPI);
  assert.deepEqual(await listHostListings(stranger), []);
});

test("hosts can't use admin actions, even on their own listing", async () => {
  const id = await addPendingListing(host);
  await assert.rejects(saveChecks(host, id, allPassed, "2026-12-01", 1), denied);
  await assert.rejects(approveListing(host, id, 1), denied);
  await assert.rejects(requestChanges(host, id, "Please change it"), denied);
  await assert.rejects(listForReview(host, "pending"), denied);
  await assert.rejects(getReview(host, id), denied);
  await assert.rejects(
    manage.createListing(host, { type: "podcast", title: "For someone", area: "saket" }, { phone: "+919811199999", name: "Someone" }),
    denied,
  );
});

test("a listing can't be submitted half filled or approved without every check", async () => {
  const draft = await manage.createListing(host, { type: "podcast", title: "Test space", area: "saket" });
  await assert.rejects(manage.submitListing(host, draft), /Still needed: description/);

  const id = await addPendingListing(host);
  const { version } = await managed(id);
  await assert.rejects(approveListing(admin, id, version), /all five checks/);
  await tick(id, { id_seen: false });
  await assert.rejects(approveListing(admin, id, version), /all five checks/);
  await tick(id);
  await approveListing(admin, id, version);
  assert.equal(await status(id), "live");
  assert.equal((await getListing(id, null))?.visited_on, "2026-12-01");
});

test("visits need a real date that isn't in the future", async () => {
  const id = await addPendingListing(host);
  const { version } = await managed(id);
  await assert.rejects(saveChecks(admin, id, allPassed, null, version), /date the space was visited/);
  await assert.rejects(saveChecks(admin, id, allPassed, "2999-01-01", version), /future/);
});

test("checks keep who and when, and only for answers that changed", async () => {
  const id = await addPendingListing(host);
  await tick(id, { id_seen: false });
  const other = await addUser({ admin: true });
  await db().query("update users set name = 'Second admin' where id = $1", [other.id]);
  await saveChecks(other, id, allPassed, "2026-12-01", (await managed(id)).version);
  const saved = (await getReview(admin, id)).checks;
  assert.equal(saved.find((check) => check.check_key === "id_seen")?.checked_by_name, "Second admin");
  assert.equal(saved.find((check) => check.check_key === "phone_verified")?.checked_by_name, "Test person");
});

test("an admin can't approve or check a version they haven't seen", async () => {
  const id = await addPendingListing(host);
  await tick(id);
  const { version } = await managed(id);
  await fillListing(host, id, { hourly_price_inr: "9000" });
  await assert.rejects(approveListing(admin, id, version), /changed after you opened it/);
  await assert.rejects(saveChecks(admin, id, allPassed, "2026-12-01", version), /changed after you opened it/);
});

test("an edit and an approval at the same moment never leave an unseen version live", async () => {
  for (let round = 0; round < 8; round++) {
    const id = await addPendingListing(host);
    await tick(id);
    const { version } = await managed(id);
    await Promise.allSettled([
      approveListing(admin, id, version),
      fillListing(host, id, { hourly_price_inr: "9000" }),
    ]);
    const after = await managed(id);
    assert.equal(after.hourly_price_inr, 9000);
    assert.equal(after.status, "pending");
  }
});

test("a host's change to a live listing goes back for approval, an admin's doesn't", async () => {
  const id = await addLiveListing();
  await fillListing(admin, id, { hourly_price_inr: "1300" });
  assert.equal(await status(id), "live");
  await fillListing(host, id, { hourly_price_inr: "1400" });
  assert.equal(await status(id), "pending");
  assert.equal(await getListing(id, null), null);
});

test("new UPI details undo the name check on all of the host's listings", async () => {
  const first = await addLiveListing();
  const second = await addLiveListing();
  await manage.savePaymentDetails(host, first, { upi_id: SECRET_UPI, upi_name: "Test Host" });
  assert.equal(await status(first), "live", "saving the same details changes nothing");
  await Promise.all([
    manage.savePaymentDetails(host, first, { upi_id: "one@bank", upi_name: "Test Host" }),
    manage.savePaymentDetails(host, second, { upi_id: "two@bank", upi_name: "Test Host" }),
  ]);
  for (const id of [first, second]) {
    assert.equal(await status(id), "pending");
    await assert.rejects(approveListing(admin, id, (await managed(id)).version), /all five checks/);
  }
});

test("a new address undoes the visit and the right to rent check", async () => {
  const id = await addLiveListing();
  await fillListing(admin, id, { address: "Somewhere else 7" });
  const after = await managed(id);
  assert.equal(after.status, "pending");
  assert.equal(after.visited_on, null);
  assert.deepEqual(
    (await getReview(admin, id)).checks.map((check) => check.check_key).sort(),
    ["id_seen", "phone_verified", "upi_name_matches"],
  );
});

test("unticking a check takes a live listing down", async () => {
  const id = await addLiveListing();
  await tick(id, { right_to_rent_seen: false });
  assert.equal(await status(id), "pending");
});

test("a listing sent for approval can't lose something it needs", async () => {
  const id = await addPendingListing(host);
  const [first] = (await managed(id)).photos;
  await assert.rejects(manage.removePhoto(host, id, first!.id), /at least 3 photos/);
  await assert.rejects(fillListing(host, id, { hourly_price_inr: "" }));
  assert.equal((await managed(id)).photo_count, 3);
  assert.equal((await managed(id)).hourly_price_inr, 1200);
});

test("the photo limit holds when uploads arrive together", async () => {
  const id = await manage.createListing(host, { type: "podcast", title: "Test space", area: "saket" });
  await Promise.allSettled(Array.from({ length: 14 }, () => manage.addPhoto(host, id, photo)));
  assert.equal((await managed(id)).photo_count, 10);
  const last = (await managed(id)).photos.at(-1)!;
  await manage.makeCoverPhoto(host, id, last.id);
  assert.equal((await managed(id)).photos[0]!.id, last.id);
});

test("an admin sends a listing back with a reason, and the host can resubmit", async () => {
  const id = await addPendingListing(host);
  await assert.rejects(requestChanges(admin, id, "ID 2345 6789 0123 seen"), /Aadhaar/);
  await requestChanges(admin, id, "Add a photo of the desk");
  assert.equal((await listHostListings(host))[0]?.last_note, "Add a photo of the desk");
  await manage.submitListing(host, id);
  assert.equal(await status(id), "pending");
});

test("an admin can create a listing for a new host, who then owns it", async () => {
  const phone = "+919811199998";
  const id = await manage.createListing(admin, { type: "kitchen", title: "For a host", area: "okhla" }, { phone, name: "New host" });
  const { rows } = await db().query("select * from users where phone = $1", [phone]);
  assert.equal(rows[0].phone_verified_at, null);
  assert.equal(rows[0].is_admin, false);
  assert.equal((await getManagedListing(id, rows[0]))?.title, "For a host");
});

test("search filters by type, area, open day and price", async () => {
  await addLiveListing({ title: "Cheap in Saket", hourly_price_inr: "500" });
  await addLiveListing({ title: "Dear in Okhla", hourly_price_inr: "5000", area: "okhla" });
  const titles = async (filters: Parameters<typeof searchListings>[0]) =>
    (await searchListings(filters)).cards.map((card) => card.title);
  assert.deepEqual(await titles({}), ["Cheap in Saket", "Dear in Okhla"]);
  assert.deepEqual(await titles({ area: "okhla" }), ["Dear in Okhla"]);
  assert.deepEqual(await titles({ maxPrice: 500 }), ["Cheap in Saket"]);
  assert.deepEqual(await titles({ type: "kitchen" }), []);
  const inTwoDays = addDays(indiaDate(new Date()), 2);
  const nextMonday = addDays(inTwoDays, (8 - weekdayOf(inTwoDays)) % 7);
  assert.equal((await titles({ date: nextMonday })).length, 2, "open on Monday");
  assert.deepEqual(await titles({ date: addDays(nextMonday, 1) }), [], "closed on Tuesday");
  assert.deepEqual(await titles({ page: 2 }), []);
});
