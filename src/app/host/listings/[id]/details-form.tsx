import { updateListing } from "@/app/host/actions";
import { AreaOptions } from "@/components/area-options";
import { ChoiceField, FieldError, Form, SelectField, SubmitButton, TextArea, TextField } from "@/components/form";
import { settings } from "@/config/settings";
import { formatMinutes, weekdays } from "@/lib/format";
import type { ManagedListing } from "@/lib/listings/queries";
import {
  backupOptions, chargeUnits, cleanupOptions, depositHelp, lightOptions, parkingOptions, soundproofingOptions, stoveOptions,
} from "@/lib/listings/schema";

const yesNoOptions = { yes: "Yes", no: "No" };
const yesNo = (value: boolean | null | undefined) => (value === true ? "yes" : value === false ? "no" : undefined);
const value = (answer: string | number | null | undefined) => answer ?? "";
const halfHours = Array.from({ length: 49 }, (_, index) => index * 30);

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-rule pt-8">
      <h3 className="text-title">{title}</h3>
      <div className="mt-5 grid gap-6 sm:grid-cols-2">{children}</div>
    </div>
  );
}

const Rupees = (props: { name: string; label: string; hint?: string; defaultValue: string | number }) => (
  <TextField inputMode="numeric" autoComplete="off" placeholder="₹" {...props} />
);
const Count = (props: { name: string; label: string; hint?: string; defaultValue: string | number }) => (
  <TextField inputMode="numeric" autoComplete="off" {...props} />
);

export function DetailsForm({ listing }: { listing: ManagedListing }) {
  const wide = "sm:col-span-2";
  return (
    <Form action={updateListing.bind(null, listing.id)} warnOnLeave>
      <div className="mt-6 grid gap-12">
        <Group title="The space">
          <TextField name="title" label="Name of the space" maxLength={80} defaultValue={listing.title} className={wide} />
          <SelectField name="area" label="Area" defaultValue={listing.area}>
            <AreaOptions />
          </SelectField>
          <Count name="max_people" label="Maximum people" defaultValue={value(listing.max_people)} />
          <TextArea name="description" label="Description" hint="What it is good for, and what guests should know." defaultValue={value(listing.description)} className={wide} />
        </Group>

        <Group title="Exact address">
          <p className={`${wide} -mb-2 max-w-[60ch]`}>A guest sees this only after you confirm their booking.</p>
          <TextArea name="address" label="Address" rows={3} autoComplete="off" defaultValue={value(listing.address)} className={wide} />
          <TextField name="landmark" label="Landmark (optional)" defaultValue={value(listing.landmark)} />
          <TextField name="pin_code" label="PIN code" inputMode="numeric" maxLength={6} defaultValue={value(listing.pin_code)} />
        </Group>

        <Group title="Price">
          <Rupees name="hourly_price_inr" label="Price per hour" defaultValue={value(listing.hourly_price_inr)} />
          <Count name="minimum_hours" label="Minimum hours" defaultValue={value(listing.minimum_hours)} />
          <Rupees name="overtime_price_inr" label="Overtime per hour" hint="If a guest runs over. Enter 0 for none." defaultValue={value(listing.overtime_price_inr)} />
          {listing.type === "kitchen" && (
            <Rupees name="security_deposit_inr" label="Security deposit (optional)" hint={depositHelp} defaultValue={listing.security_deposit_inr || ""} />
          )}
          <ChoiceField
            name="setup_time_paid" label="Is setup time paid?" hint="Yes means setup counts as booked time."
            options={yesNoOptions} defaultValue={yesNo(listing.setup_time_paid)} className={wide}
          />
        </Group>

        <Charges listing={listing} />
        <OpenHours listing={listing} />

        {listing.type === "podcast" ? <PodcastFields listing={listing} /> : <KitchenFields listing={listing} />}

        <Group title="Building and comfort">
          <ChoiceField name="has_ac" label="AC" options={yesNoOptions} defaultValue={yesNo(listing.has_ac)} />
          <ChoiceField name="has_lift" label="Lift" options={yesNoOptions} defaultValue={yesNo(listing.has_lift)} />
          <SelectField name="parking" label="Parking" defaultValue={value(listing.parking)}>
            <Options options={parkingOptions} />
          </SelectField>
          <SelectField name="power_backup" label="Power backup" defaultValue={value(listing.power_backup)}>
            <Options options={backupOptions} />
          </SelectField>
          <TextField name="floor" label="Floor" hint="0 for ground, -1 for basement." defaultValue={value(listing.floor)} />
          <TextArea name="access_notes" label="Building access" hint="Gate entry, stairs, loading. Leave out the address." defaultValue={value(listing.access_notes)} className={wide} />
          <TextArea name="noise_notes" label="Noise" hint="Traffic, neighbours, quiet hours." defaultValue={value(listing.noise_notes)} className={wide} />
          <TextArea name="house_rules" label="House rules" defaultValue={value(listing.house_rules)} className={wide} />
        </Group>
      </div>
      <div className="mt-10">
        <SubmitButton busy="Saving…">Save details</SubmitButton>
      </div>
    </Form>
  );
}

function Options({ options }: { options: Record<string, string> }) {
  return (
    <>
      <option value="">Choose one</option>
      {Object.entries(options).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </>
  );
}

function PodcastFields({ listing: { details } }: { listing: Extract<ManagedListing, { type: "podcast" }> }) {
  const wide = "sm:col-span-2";
  return (
    <Group title="Recording">
      <Count name="mics" label="Mics" defaultValue={value(details.mics)} />
      <Count name="seats" label="Seats" defaultValue={value(details.seats)} />
      <Count name="cameras" label="Cameras" hint="0 if audio only." defaultValue={value(details.cameras)} />
      <TextField name="lights" label="Lights" placeholder="Two softboxes" defaultValue={value(details.lights)} />
      <SelectField name="soundproofing" label="Soundproofing" defaultValue={value(details.soundproofing)}>
        <Options options={soundproofingOptions} />
      </SelectField>
      <ChoiceField name="operator_included" label="Operator included?" options={yesNoOptions} defaultValue={yesNo(details.operator_included)} />
      <TextArea name="file_delivery" label="How are files delivered?" hint="For example, raw files in a shared folder the same day." defaultValue={value(details.file_delivery)} className={wide} />
    </Group>
  );
}

function KitchenFields({ listing: { details } }: { listing: Extract<ManagedListing, { type: "kitchen" }> }) {
  const wide = "sm:col-span-2";
  return (
    <Group title="Kitchen">
      <SelectField name="stove" label="Gas or induction" defaultValue={value(details.stove)}>
        <Options options={stoveOptions} />
      </SelectField>
      <SelectField name="natural_light" label="Natural light" defaultValue={value(details.natural_light)}>
        <Options options={lightOptions} />
      </SelectField>
      <TextArea name="appliances" label="Appliances" defaultValue={value(details.appliances)} className={wide} />
      <TextArea name="utensils" label="Utensils and props" defaultValue={value(details.utensils)} className={wide} />
      <TextField name="crew_space" label="Crew space" placeholder="Room for six behind the camera" defaultValue={value(details.crew_space)} className={wide} />
      <ChoiceField name="non_veg_allowed" label="Non-veg allowed?" options={yesNoOptions} defaultValue={yesNo(details.non_veg_allowed)} />
      <SelectField name="cleanup" label="Who cleans up?" defaultValue={value(details.cleanup)}>
        <Options options={cleanupOptions} />
      </SelectField>
    </Group>
  );
}

function Charges({ listing }: { listing: ManagedListing }) {
  const shown = Math.min(settings.listing.maxCharges, listing.charges.length + 3);
  return (
    <div className="border-t border-rule pt-8">
      <h3 className="text-title">Extra charges</h3>
      <p className="mt-2 max-w-[60ch]">
        List everything a guest could pay on top of the hourly price. Leave the rows empty if there is nothing extra. Save to
        get more rows.
      </p>
      <div className="mt-5 grid gap-6">
        {Array.from({ length: shown }, (_, index) => {
          const charge = listing.charges[index];
          return (
            // Keyed by content so rows line up again after a save removes one.
            <fieldset key={`${index}-${charge?.label ?? ""}`} className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_10rem_10rem]">
              <legend className="sr-only">Extra charge {index + 1}</legend>
              <input className="input col-span-2 sm:col-span-1" name={`charge_label_${index}`} aria-label="What it is for" placeholder="What it is for" maxLength={80} defaultValue={charge?.label} />
              <input className="input" name={`charge_amount_${index}`} aria-label="Amount in rupees" placeholder="₹" inputMode="numeric" autoComplete="off" defaultValue={charge?.amount_inr} />
              <select className="input" name={`charge_unit_${index}`} aria-label="How it is charged" defaultValue={charge?.unit ?? "booking"}>
                {Object.entries(chargeUnits).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
              <select className="input col-span-2 sm:col-span-1" name={`charge_required_${index}`} aria-label="Is it optional?" defaultValue={charge?.is_required ? "yes" : "no"}>
                <option value="no">Optional</option>
                <option value="yes">Always added</option>
              </select>
              <div className="col-span-full -mt-3 empty:hidden">
                <FieldError name={`charge_${index}`} />
              </div>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}

function OpenHours({ listing }: { listing: ManagedListing }) {
  const saved = new Map(listing.hours.map((day) => [day.weekday, day]));
  return (
    <div className="border-t border-rule pt-8">
      <h3 className="text-title">Open hours</h3>
      <p className="mt-2 max-w-[60ch]">Tick the days guests can book. You only have to answer requests during these hours.</p>
      <ul className="mt-5 grid gap-3">
        {weekdays.map((day, weekday) => {
          const hours = saved.get(weekday);
          return (
            <li key={day} className="grid grid-cols-2 items-center gap-x-3 sm:grid-cols-[10rem_1fr_1fr]">
              <label className="col-span-2 flex min-h-11 items-center gap-3 font-semibold sm:col-span-1">
                <input type="checkbox" name={`open_${weekday}`} defaultChecked={!!hours} className="size-5 accent-ink" />
                {day}
              </label>
              <select className="input" name={`opens_${weekday}`} aria-label={`${day} opens`} defaultValue={hours?.opens_min ?? 600}>
                {halfHours.slice(0, -1).map((time) => <option key={time} value={time}>{formatMinutes(time)}</option>)}
              </select>
              <select className="input" name={`closes_${weekday}`} aria-label={`${day} closes`} defaultValue={hours?.closes_min ?? 1200}>
                {halfHours.slice(1).map((time) => <option key={time} value={time}>{formatMinutes(time)}</option>)}
              </select>
              <div className="col-span-full">
                <FieldError name={`hours_${weekday}`} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
