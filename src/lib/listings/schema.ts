import { z } from "zod";
import { isArea } from "../../config/areas.ts";
import { settings } from "../../config/settings.ts";
import { formatInr, weekdays } from "../format.ts";

/** The choices a listing can make, with the words used on every screen. */
export const listingTypes = { podcast: "Podcast room", kitchen: "Kitchen studio" } as const;
export const parkingOptions = {
  none: "No parking",
  street: "Street parking",
  free: "Free parking on site",
  paid: "Paid parking nearby",
} as const;
export const backupOptions = { none: "No power backup", partial: "Partial power backup", full: "Full power backup" } as const;
export const soundproofingOptions = { none: "No soundproofing", partial: "Partly soundproofed", full: "Fully soundproofed" } as const;
export const stoveOptions = { gas: "Gas", induction: "Induction", both: "Gas and induction" } as const;
export const lightOptions = { none: "No natural light", some: "Some natural light", good: "Good natural light" } as const;
export const cleanupOptions = { host: "Host cleans up", guest: "Guest cleans up", shared: "Guest and host share cleaning" } as const;
export const chargeUnits = { booking: "per booking", hour: "per hour", person: "per person" } as const;
export const statusLabels = {
  draft: "Draft",
  pending: "Waiting for approval",
  changes_needed: "Changes needed",
  live: "Live",
  paused: "Paused",
  removed: "Removed",
} as const;

export type ListingType = keyof typeof listingTypes;
export type ListingStatus = keyof typeof statusLabels;
export type ChargeUnit = keyof typeof chargeUnits;

export const isListingType = (value: unknown): value is ListingType =>
  typeof value === "string" && Object.hasOwn(listingTypes, value);

// Drafts can be saved half filled, so an empty answer is null, not an error.
const blank = (value: unknown) => (value === undefined || (typeof value === "string" && !value.trim()) ? null : value);
const text = (max: number) =>
  z.preprocess(blank, z.string().trim().max(max, `Keep this under ${max} characters.`).nullable());
const whole = (min: number, max: number, unit = "") =>
  z.preprocess(
    (value) => {
      const filled = blank(value);
      if (typeof filled !== "string") return filled;
      const plain = filled.replace(/[₹,\s]/g, "");
      return /^-?\d+$/.test(plain) ? Number(plain) : Number.NaN;
    },
    z
      .number(`Enter a whole number${unit}.`)
      .int()
      .min(min, `Enter ${min} or more.`)
      .max(max, `Enter ${max.toLocaleString("en-IN")} or less.`)
      .nullable(),
  );
const rupees = (min: number, max = 200_000) => whole(min, max, " of rupees");
const yesNo = z.preprocess((value) => (value === "yes" ? true : value === "no" ? false : null), z.boolean().nullable());
const choice = <T extends Record<string, string>>(options: T) =>
  z.preprocess(blank, z.enum(Object.keys(options) as [keyof T & string, ...(keyof T & string)[]], "Choose one.").nullable());

const deposit = settings.damage.maxKitchenDepositInr;

const shared = {
  title: z.string().trim().min(5, "Give the space a name of at least 5 letters.").max(80, "Keep the name under 80 characters."),
  area: z.string().refine(isArea, "Choose an area."),
  description: text(1500),
  hourly_price_inr: rupees(1),
  minimum_hours: whole(1, 12),
  max_people: whole(1, 200),
  overtime_price_inr: rupees(0),
  setup_time_paid: yesNo,
  parking: choice(parkingOptions),
  has_ac: yesNo,
  power_backup: choice(backupOptions),
  floor: whole(-3, 80),
  has_lift: yesNo,
  access_notes: text(500),
  noise_notes: text(500),
  house_rules: text(1500),
  address: text(300),
  landmark: text(150),
  pin_code: z.preprocess(blank, z.string().trim().regex(/^[1-9]\d{5}$/, "Enter the 6-digit PIN code.").nullable()),
};

const podcast = {
  mics: whole(0, 20),
  seats: whole(1, 50),
  cameras: whole(0, 20),
  lights: text(200),
  soundproofing: choice(soundproofingOptions),
  operator_included: yesNo,
  file_delivery: text(300),
};

const kitchen = {
  stove: choice(stoveOptions),
  appliances: text(500),
  utensils: text(500),
  natural_light: choice(lightOptions),
  crew_space: text(300),
  non_veg_allowed: yesNo,
  cleanup: choice(cleanupOptions),
};

const schemas = {
  podcast: z.object({ ...shared, ...podcast }),
  kitchen: z.object({
    ...shared,
    ...kitchen,
    security_deposit_inr: whole(0, deposit).refine((value) => value === null || value <= deposit),
  }),
};

export type PodcastDetails = z.infer<z.ZodObject<typeof podcast>>;
export type KitchenDetails = z.infer<z.ZodObject<typeof kitchen>>;
export const detailKeys = {
  podcast: Object.keys(podcast) as (keyof PodcastDetails)[],
  kitchen: Object.keys(kitchen) as (keyof KitchenDetails)[],
};

export type Hours = { weekday: number; opens_min: number; closes_min: number };
export type Charge = { label: string; amount_inr: number; unit: ChargeUnit; is_required: boolean };
type SharedInput = z.infer<z.ZodObject<typeof shared>>;
export type ListingInput = SharedInput & {
  security_deposit_inr: number;
  details: PodcastDetails | KitchenDetails;
  hours: Hours[];
  charges: Charge[];
};

export type FieldErrors = Record<string, string>;
export type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[issue.path.join(".")] ??= issue.message;
  return errors;
}

const looksLikeAadhaar = /(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)/;
export const aadhaarProblem = (value: string | null | undefined) =>
  value && looksLikeAadhaar.test(value)
    ? "This looks like an Aadhaar number. Kirayo never stores those, so please remove it."
    : null;

/** Reads the whole edit form. Field names match the form's input names. */
export function parseListingForm(type: ListingType, form: FormData): Parsed<ListingInput> {
  const raw: Record<string, unknown> = Object.fromEntries(form);
  const result = schemas[type].safeParse(raw);
  const errors = result.success ? {} : fieldErrors(result.error);

  for (const [name, value] of Object.entries(raw)) {
    const problem = typeof value === "string" ? aadhaarProblem(value) : null;
    if (problem) errors[name] ??= problem;
  }

  const hours: Hours[] = [];
  weekdays.forEach((day, weekday) => {
    if (raw[`open_${weekday}`] !== "on") return;
    const opens = Number(raw[`opens_${weekday}`]);
    const closes = Number(raw[`closes_${weekday}`]);
    const valid = [opens, closes].every((time) => Number.isInteger(time) && time >= 0 && time <= 1440 && time % 30 === 0);
    if (!valid || opens >= closes) errors[`hours_${weekday}`] = `${day} must close after it opens.`;
    else hours.push({ weekday, opens_min: opens, closes_min: closes });
  });

  const charges: Charge[] = [];
  for (let index = 0; index < settings.listing.maxCharges; index++) {
    const label = String(raw[`charge_label_${index}`] ?? "").trim();
    const amount = String(raw[`charge_amount_${index}`] ?? "").trim();
    if (!label && !amount) continue;
    const parsed = rupees(1).safeParse(amount);
    const unit = String(raw[`charge_unit_${index}`]);
    if (!label || label.length > 80) errors[`charge_${index}`] = "Say what this charge is for, in under 80 characters.";
    else if (!parsed.success || parsed.data === null) errors[`charge_${index}`] = "Enter the charge as a whole number of rupees.";
    else if (!Object.hasOwn(chargeUnits, unit)) errors[`charge_${index}`] = "Choose how this is charged.";
    else {
      charges.push({
        label,
        amount_inr: parsed.data,
        unit: unit as ChargeUnit,
        is_required: raw[`charge_required_${index}`] === "yes",
      });
    }
  }

  if (!result.success || Object.keys(errors).length > 0) return { ok: false, errors };

  const values: Record<string, unknown> = result.data;
  const details = Object.fromEntries(detailKeys[type].map((key) => [key, values[key]]));
  const common = Object.fromEntries(Object.keys(shared).map((key) => [key, values[key]]));
  return {
    ok: true,
    data: {
      ...(common as SharedInput),
      security_deposit_inr: type === "kitchen" ? ((values.security_deposit_inr as number | null) ?? 0) : 0,
      details: details as PodcastDetails | KitchenDetails,
      hours,
      charges,
    },
  };
}

export const paymentSchema = z.object({
  upi_id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$/, "A UPI ID looks like name@bank."),
  upi_name: z.string().trim().min(2, "Enter the name on the UPI account.").max(100, "Keep this under 100 characters."),
});

const requiredLabels: Record<string, string> = {
  description: "description",
  hourly_price_inr: "hourly price",
  minimum_hours: "minimum hours",
  max_people: "maximum people",
  overtime_price_inr: "overtime rate",
  setup_time_paid: "whether setup time is paid",
  parking: "parking",
  has_ac: "AC",
  power_backup: "power backup",
  floor: "floor",
  has_lift: "lift",
  access_notes: "building access",
  noise_notes: "noise notes",
  house_rules: "house rules",
  mics: "mics",
  seats: "seats",
  cameras: "cameras",
  lights: "lights",
  soundproofing: "soundproofing",
  operator_included: "whether an operator is included",
  file_delivery: "how files are delivered",
  stove: "gas or induction",
  appliances: "appliances",
  utensils: "utensils and props",
  natural_light: "natural light",
  crew_space: "crew space",
  non_veg_allowed: "whether non-veg is allowed",
  cleanup: "who cleans up",
};

type Completeness = {
  type: ListingType;
  details: object;
  hours: unknown[];
  photo_count: number;
  has_address: boolean;
  has_payment_details: boolean;
};

/** What still has to be filled in before a listing can be sent for approval. */
export function missingFields(listing: Completeness): string[] {
  const values = { ...listing, ...listing.details } as Record<string, unknown>;
  const own = new Set<string>(detailKeys[listing.type]);
  const other = new Set<string>(detailKeys[listing.type === "podcast" ? "kitchen" : "podcast"]);
  const missing = Object.entries(requiredLabels)
    .filter(([key]) => own.has(key) || !other.has(key))
    .filter(([key]) => values[key] === null || values[key] === undefined)
    .map(([, label]) => label);
  if (listing.hours.length === 0) missing.push("open hours");
  if (!listing.has_address) missing.push("exact address and PIN code");
  if (listing.photo_count < settings.listing.minPhotos) missing.push(`at least ${settings.listing.minPhotos} photos`);
  if (!listing.has_payment_details) missing.push("UPI details");
  return missing;
}

export const depositHelp = `Up to ${formatInr(deposit)}. Leave empty for no deposit.`;
