/**
 * The booking rules as plain functions. They use no database or clock of their
 * own, so the booking form, the server and the tests all share them.
 */
import { settings } from "../../config/settings.ts";
import { weekdayOf } from "../format.ts";
import { addDays, HOUR, indiaDate, indiaTime } from "../india-time.ts";
import type { Charge, Hours, ListingType } from "../listings/schema.ts";

const rules = settings.booking;
const MINUTE = 60_000;

export type Busy = { from: Date; to: Date };
export type Slot = { startsAt: Date; endsAt: Date; heldUntil: Date };

export function slotFor(type: ListingType, startsAt: Date, hours: number): Slot {
  const endsAt = new Date(startsAt.getTime() + hours * HOUR);
  return { startsAt, endsAt, heldUntil: new Date(endsAt.getTime() + rules.gapMinutes[type] * MINUTE) };
}

const overlaps = (slot: Slot, busy: Busy) => slot.startsAt < busy.to && busy.from < slot.heldUntil;

/** The start times, in minutes after midnight in India, that a guest can ask for. */
export function startTimes(
  listing: { type: ListingType; hours: Hours[] },
  date: string,
  hours: number,
  busy: Busy[],
  now: Date,
): number[] {
  const open = listing.hours.find((day) => day.weekday === weekdayOf(date));
  if (!open || date > addDays(indiaDate(now), rules.maxDaysAhead)) return [];
  const earliest = now.getTime() + rules.minimumNoticeHours * HOUR;
  const times: number[] = [];
  const step = rules.startEveryMinutes;
  for (let start = Math.ceil(open.opens_min / step) * step; start + hours * 60 <= open.closes_min; start += step) {
    const slot = slotFor(listing.type, indiaTime(date, start), hours);
    if (slot.startsAt.getTime() >= earliest && !busy.some((other) => overlaps(slot, other))) times.push(start);
  }
  return times;
}

/**
 * When a request runs out: two hours of open time from now, but never later
 * than three hours before the start.
 */
export function replyDeadline(now: Date, startsAt: Date, openHours: Hours[]): Date {
  const latest = startsAt.getTime() - rules.replyClosesHoursBeforeStart * HOUR;
  let left = rules.hostReplyHours * HOUR;
  for (let date = indiaDate(now); indiaTime(date, 0).getTime() < latest; date = addDays(date, 1)) {
    const open = openHours.find((day) => day.weekday === weekdayOf(date));
    if (!open) continue;
    const from = Math.max(now.getTime(), indiaTime(date, open.opens_min).getTime());
    const to = indiaTime(date, open.closes_min).getTime();
    if (to <= from) continue;
    if (to - from >= left) return new Date(Math.min(from + left, latest));
    left -= to - from;
  }
  return new Date(latest);
}

export const payDeadline = (acceptedAt: Date) => new Date(acceptedAt.getTime() + rules.payAdvanceHours * HOUR);

/** A share of a whole number of rupees, rounded to the nearest rupee. */
const share = (amount: number, percent: number) => Math.floor((amount * percent + 50) / 100);

/** What the guest gets back if they cancel now. An exact limit counts in the guest's favour. */
export function refundIfGuestCancels(advance: number, startsAt: Date, now: Date): number {
  const { fullRefundHoursBefore, partRefundHoursBefore, partRefundPercent } = settings.cancellation;
  const notice = startsAt.getTime() - now.getTime();
  if (notice >= fullRefundHoursBefore * HOUR) return advance;
  if (notice >= partRefundHoursBefore * HOUR) return Math.ceil((advance * partRefundPercent) / 100);
  return 0;
}

export const noShowFrom = (startsAt: Date) => new Date(startsAt.getTime() + settings.cancellation.noShowMinutes * MINUTE);

export type PricedCharge = Charge & { total_inr: number };
export type Price = { hours: number; space_inr: number; charges: PricedCharge[]; total_inr: number; advance_inr: number };

/** Charges marked as required are always added. `extras` picks the optional ones by position. */
export function priceFor(
  listing: { hourly_price_inr: number; charges: Charge[] },
  hours: number,
  people: number,
  extras: number[],
): Price {
  const times = { booking: 1, hour: hours, person: people };
  const charges = listing.charges
    .filter((charge, index) => charge.is_required || extras.includes(index))
    .map((charge) => ({ ...charge, total_inr: charge.amount_inr * times[charge.unit] }));
  const space = listing.hourly_price_inr * hours;
  const total = space + charges.reduce((sum, charge) => sum + charge.total_inr, 0);
  return { hours, space_inr: space, charges, total_inr: total, advance_inr: share(total, rules.advancePercent) };
}
