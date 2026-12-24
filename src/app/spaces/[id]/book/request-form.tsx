"use client";

import { useState } from "react";
import { requestBooking } from "@/app/bookings/actions";
import { BookingPrice } from "@/components/booking-price";
import { Form, SelectField, SubmitButton, TextArea, TextField } from "@/components/form";
import { NoGuarantee } from "@/components/refund-rules";
import { settings } from "@/config/settings";
import { priceFor, startTimes, type Busy } from "@/lib/bookings/rules";
import { countOf, formatInr, formatMinutes } from "@/lib/format";
import { addDays, indiaDate } from "@/lib/india-time";
import { chargeUnits, type Charge, type Hours, type ListingType } from "@/lib/listings/schema";

const rules = settings.booking;

type Props = {
  listing: {
    id: string;
    type: ListingType;
    hours: Hours[];
    charges: Charge[];
    hourly_price_inr: number;
    minimum_hours: number;
    max_people: number;
    overtime_price_inr: number;
    security_deposit_inr: number;
  };
  busy: Busy[];
  now: Date;
};

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);

export function RequestForm({ listing, busy, now }: Props) {
  const today = indiaDate(now);
  const lastDay = addDays(today, rules.maxDaysAhead);
  const [hours, setHours] = useState(listing.minimum_hours);
  const [date, setDate] = useState(
    () => range(0, rules.maxDaysAhead).map((day) => addDays(today, day)).find((day) => startTimes(listing, day, listing.minimum_hours, busy, now).length > 0) ?? "",
  );
  const [chosenStart, setStart] = useState("");
  const [people, setPeople] = useState(1);
  const [extras, setExtras] = useState<number[]>([]);

  const times = date ? startTimes(listing, date, hours, busy, now) : [];
  // A time that no longer fits after changing the date or hours is dropped.
  const start = times.includes(Number(chosenStart)) ? chosenStart : "";
  const price = priceFor(listing, hours, people, extras);
  const optional = listing.charges.map((charge, index) => ({ ...charge, index })).filter((charge) => !charge.is_required);

  return (
    <Form action={requestBooking.bind(null, listing.id)} className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
      <div className="grid content-start gap-6 sm:grid-cols-2">
        <TextField
          name="date" label="Date" type="date" required min={today} max={lastDay}
          value={date} onChange={(event) => setDate(event.target.value)}
        />
        <SelectField name="hours" label="Hours" value={hours} onChange={(event) => setHours(Number(event.target.value))}>
          {range(listing.minimum_hours, rules.maxHours).map((count) => (
            <option key={count} value={count}>{countOf(count, "hour", "hours")}</option>
          ))}
        </SelectField>
        <SelectField
          name="start" label="Start time" value={start} onChange={(event) => setStart(event.target.value)} disabled={times.length === 0}
          hint={date && times.length === 0 ? `Nothing free for ${countOf(hours, "hour", "hours")} on this day. Try another day or fewer hours.` : "Only free times are listed."}
        >
          <option value="">Choose a time</option>
          {times.map((time) => (
            <option key={time} value={time}>{formatMinutes(time)} to {formatMinutes(time + hours * 60)}</option>
          ))}
        </SelectField>
        <SelectField
          name="people" label="People" hint="Everyone in the room, crew included."
          value={people} onChange={(event) => setPeople(Number(event.target.value))}
        >
          {range(1, listing.max_people).map((count) => (
            <option key={count} value={count}>{count}</option>
          ))}
        </SelectField>
        {optional.length > 0 && (
          <fieldset className="sm:col-span-2">
            <legend className="font-semibold">Extras</legend>
            {optional.map((charge) => (
              <label key={charge.index} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox" name="extras" value={charge.index} className="size-5 shrink-0 accent-ink"
                  checked={extras.includes(charge.index)}
                  onChange={(event) => setExtras(event.target.checked ? [...extras, charge.index] : extras.filter((index) => index !== charge.index))}
                />
                <span>{charge.label}, {formatInr(charge.amount_inr)} {chargeUnits[charge.unit]}</span>
              </label>
            ))}
          </fieldset>
        )}
        <TextArea
          name="purpose" label="What will you use it for?" hint="The host reads this before replying."
          className="sm:col-span-2" maxLength={500} required
        />
      </div>
      <div className="well self-start p-5 sm:p-6">
        <h2 className="mb-4 text-title">Full price</h2>
        <BookingPrice
          {...price} hourly_price_inr={listing.hourly_price_inr} security_deposit_inr={listing.security_deposit_inr}
          overtime_price_inr={listing.overtime_price_inr}
        />
        <p className="mt-3 text-sm text-ink-2"><NoGuarantee /></p>
        <input type="hidden" name="expected_total" value={price.total_inr} />
        <SubmitButton busy="Sending…" className="btn btn-primary mt-6 w-full">Send request</SubmitButton>
        <p className="mt-3 text-sm text-ink-2">Nothing to pay now. The slot is held only once the host accepts.</p>
      </div>
    </Form>
  );
}
