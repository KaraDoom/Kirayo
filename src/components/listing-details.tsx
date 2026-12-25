import { settings } from "@/config/settings";
import { formatInr, formatMinutes, weekdays } from "@/lib/format";
import type { Listing } from "@/lib/listings/queries";
import {
  backupOptions, chargeUnits, cleanupOptions, lightOptions, parkingOptions, soundproofingOptions, stoveOptions,
} from "@/lib/listings/schema";

type Row = [label: string, value: React.ReactNode];

const count = (amount: number | null, one: string, many: string) =>
  amount === null || amount === undefined ? null : amount === 0 ? `No ${many}` : `${amount} ${amount === 1 ? one : many}`;
const either = (value: boolean | null | undefined, yes: string, no: string) => (value === null || value === undefined ? null : value ? yes : no);
const pick = <T extends Record<string, string>>(options: T, key: keyof T | null | undefined) => (key ? options[key] : null);
const floorName = (floor: number | null) =>
  floor === null ? null : floor === 0 ? "Ground floor" : floor < 0 ? `Basement ${-floor}` : `Floor ${floor}`;

/** Everything a guest needs to know, for the listing page and the admin review. */
export function ListingDetails({ listing }: { listing: Listing }) {
  const equipment: Row[] =
    listing.type === "podcast"
      ? [
          ["Mics", count(listing.details.mics, "mic", "mics")],
          ["Seats", count(listing.details.seats, "seat", "seats")],
          ["Cameras", count(listing.details.cameras, "camera", "cameras")],
          ["Lights", listing.details.lights],
          ["Soundproofing", pick(soundproofingOptions, listing.details.soundproofing)],
          ["Operator", either(listing.details.operator_included, "Included", "Not included")],
          ["Your files", listing.details.file_delivery],
        ]
      : [
          ["Cooking", pick(stoveOptions, listing.details.stove)],
          ["Appliances", listing.details.appliances],
          ["Utensils and props", listing.details.utensils],
          ["Natural light", pick(lightOptions, listing.details.natural_light)],
          ["Crew space", listing.details.crew_space],
          ["Non-veg", either(listing.details.non_veg_allowed, "Allowed", "Not allowed")],
          ["Cleaning", pick(cleanupOptions, listing.details.cleanup)],
        ];

  const building: Row[] = [
    ["AC", either(listing.has_ac, "Yes", "No AC")],
    ["Power", pick(backupOptions, listing.power_backup)],
    ["Parking", pick(parkingOptions, listing.parking)],
    ["Floor", floorName(listing.floor)],
    ["Lift", either(listing.has_lift, "Yes", "No lift")],
    ["Building access", listing.access_notes],
    ["Noise", listing.noise_notes],
  ];

  const hours = new Map(listing.hours.map((day) => [day.weekday, day]));
  const week: Row[] = [1, 2, 3, 4, 5, 6, 0].map((weekday) => {
    const day = hours.get(weekday);
    return [weekdays[weekday]!, day ? `${formatMinutes(day.opens_min)} to ${formatMinutes(day.closes_min)}` : "Closed"];
  });

  return (
    <div className="grid gap-14">
      {listing.description && (
        <Section title="About the space">
          <p className="max-w-[65ch] whitespace-pre-line">{listing.description}</p>
        </Section>
      )}
      <Section title={listing.type === "podcast" ? "For recording" : "For cooking and shooting"}>
        <Facts rows={equipment} />
      </Section>
      <Section title="Building and comfort">
        <Facts rows={building} />
      </Section>
      <Section title="Open hours">
        <Facts rows={week} />
      </Section>
      {listing.house_rules && (
        <Section title="House rules">
          <p className="max-w-[65ch] whitespace-pre-line">{listing.house_rules}</p>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-title">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: Row[] }) {
  return (
    <dl className="ruled">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-6 py-3">
          <dt className="text-muted">{label}</dt>
          <dd className="whitespace-pre-line">{value ?? "Not filled in"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Every rupee a guest could pay. */
export function PriceList({ listing }: { listing: Listing }) {
  const { hourly_price_inr: price, minimum_hours: hours } = listing;
  const rows: Row[] = [];
  if (price && hours) rows.push([`Shortest booking, ${hours} ${hours === 1 ? "hour" : "hours"}`, formatInr(price * hours)]);
  for (const charge of listing.charges) {
    rows.push([`${charge.label}${charge.is_required ? "" : " (optional)"}`, `${formatInr(charge.amount_inr)} ${chargeUnits[charge.unit]}`]);
  }
  if (listing.overtime_price_inr !== null) {
    rows.push(["Overtime", listing.overtime_price_inr === 0 ? "No charge" : `${formatInr(listing.overtime_price_inr)} per hour`]);
  }
  if (listing.security_deposit_inr > 0) rows.push(["Security deposit, returned to you", formatInr(listing.security_deposit_inr)]);
  if (listing.setup_time_paid !== null) rows.push(["Setup time", listing.setup_time_paid ? "Counts as booked time" : "Free"]);
  return (
    <>
      <p className="text-page font-bold tracking-tight tabular-nums">
        {price ? formatInr(price) : "No price yet"} {price && <span className="text-base font-normal tracking-normal">an hour</span>}
      </p>
      <dl className="ruled mt-5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-3">
            <dt className="min-w-0">{label}</dt>
            <dd className="shrink-0 text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-ink-2">
        You pay the host directly: {settings.booking.advancePercent}% after they accept, the rest when you arrive.
      </p>
    </>
  );
}
