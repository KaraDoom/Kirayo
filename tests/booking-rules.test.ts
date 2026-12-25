import assert from "node:assert/strict";
import { test } from "node:test";
import { settings } from "../src/config/settings.ts";
import { payDeadline, priceFor, replyDeadline, slotFor, startTimes } from "../src/lib/bookings/rules.ts";
import { indiaDate, indiaTime } from "../src/lib/india-time.ts";

// 2026-12-28 is a Monday.
const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const allWeek = (opens: number, closes: number) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens_min: opens * 60, closes_min: closes * 60 }));

test("India times convert both ways, across midnight", () => {
  assert.equal(indiaTime("2026-12-28", 9 * 60).toISOString(), "2026-12-28T03:30:00.000Z");
  assert.equal(indiaDate(new Date("2026-12-27T18:29:59Z")), "2026-12-27");
  assert.equal(indiaDate(new Date("2026-12-27T18:30:00Z")), "2026-12-28");
});

test("the gap after a booking depends on the type", () => {
  const start = at("2026-12-28", "10:00");
  assert.deepEqual(slotFor("podcast", start, 2).heldUntil, at("2026-12-28", "12:30"));
  assert.deepEqual(slotFor("kitchen", start, 2).heldUntil, at("2026-12-28", "13:00"));
});

test("the host gets two open hours to reply", () => {
  const start = at("2026-12-30", "12:00");
  const hours = allWeek(10, 20);
  const cases = [
    ["during open hours", at("2026-12-28", "11:00"), at("2026-12-28", "13:00")],
    ["before opening", at("2026-12-28", "07:00"), at("2026-12-28", "12:00")],
    ["split over the night", at("2026-12-28", "19:30"), at("2026-12-29", "11:30")],
    ["exactly at closing", at("2026-12-28", "20:00"), at("2026-12-29", "12:00")],
    ["just after midnight", at("2026-12-29", "00:10"), at("2026-12-29", "12:00")],
  ] as const;
  for (const [name, now, expected] of cases) assert.deepEqual(replyDeadline(now, start, hours), expected, name);
});

test("closed days don't count towards the reply time", () => {
  const mondayAndThursday = [1, 4].map((weekday) => ({ weekday, opens_min: 600, closes_min: 1200 }));
  assert.deepEqual(replyDeadline(at("2026-12-28", "19:00"), at("2027-01-04", "12:00"), mondayAndThursday), at("2026-12-31", "11:00"));
});

test("a reply is never due later than three hours before the start", () => {
  const start = at("2026-12-29", "12:00");
  assert.deepEqual(replyDeadline(at("2026-12-28", "19:00"), start, allWeek(10, 20)), at("2026-12-29", "09:00"));
  assert.deepEqual(replyDeadline(at("2026-12-28", "23:00"), start, allWeek(8, 20)), at("2026-12-29", "09:00"));
  assert.deepEqual(replyDeadline(at("2026-12-28", "23:00"), start, []), at("2026-12-29", "09:00"));
});

test("the advance is due two hours after acceptance", () => {
  assert.deepEqual(payDeadline(at("2026-12-28", "11:00")), at("2026-12-28", "13:00"));
});

test("start times respect notice, open hours, the gap and other bookings", () => {
  const listing = { type: "podcast" as const, hours: allWeek(10, 16) };
  const now = at("2026-12-27", "23:00");
  const free = startTimes(listing, "2026-12-28", 2, [], now);
  assert.equal(free[0], 11 * 60, "12 hours after 11 pm");
  assert.equal(free.at(-1), 14 * 60, "ends at closing time");

  const busy = [{ from: at("2026-12-28", "13:00"), to: at("2026-12-28", "14:30") }];
  assert.deepEqual(startTimes(listing, "2026-12-28", 1, busy, now), [11 * 60, 11 * 60 + 30, 14 * 60 + 30, 15 * 60]);
  assert.deepEqual(startTimes(listing, "2026-12-28", 7, [], now), []);
  assert.deepEqual(startTimes(listing, "2027-06-01", 2, [], now), [], "too far ahead");
});

test("the price adds required and chosen charges, and the advance is a whole number", () => {
  const listing = {
    hourly_price_inr: 1111,
    charges: [
      { label: "Cleaning", amount_inr: 500, unit: "booking", is_required: true },
      { label: "Editor", amount_inr: 200, unit: "hour", is_required: false },
      { label: "Lunch", amount_inr: 50, unit: "person", is_required: false },
    ] as const,
  };
  const charges = [...listing.charges];
  const basic = priceFor({ ...listing, charges }, 3, 4, []);
  assert.equal(basic.total_inr, 3333 + 500);
  assert.equal(basic.advance_inr, 1150, "30% of 3,833 is 1,149.90");
  const full = priceFor({ ...listing, charges }, 3, 4, [1, 2]);
  assert.equal(full.total_inr, 3333 + 500 + 600 + 200);
  assert.equal(settings.booking.advancePercent, 30);
});
