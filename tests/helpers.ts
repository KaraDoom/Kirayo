import type { User } from "../src/lib/auth.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a database the tests may wipe");
process.env.DATABASE_URL = url;
process.env.APP_SECRET = "test-secret-test-secret-test-secret";
process.env.SMS_PROVIDER = "test";
process.env.ADMIN_PHONE = "+919800000001";

const { db } = await import("../src/lib/db.ts");
const { migrate } = await import("../src/lib/migrate.ts");
const manage = await import("../src/lib/listings/manage.ts");
const { parseListingForm } = await import("../src/lib/listings/schema.ts");

export async function resetDatabase() {
  await db().query("drop schema public cascade");
  await db().query("create schema public");
  await migrate();
}

export const closeDatabase = () => db().end();

let nextPhone = 9_811_000_000;
export async function addUser(options: { admin?: boolean } = {}): Promise<User> {
  const { rows } = await db().query<User>(
    `insert into users (phone, name, email, is_admin, phone_verified_at) values ($1, 'Test person', 'test@example.com', $2, now())
     returning id, phone, name, email, is_admin`,
    [`+91${nextPhone++}`, options.admin ?? false],
  );
  return rows[0]!;
}

export const SECRET_ADDRESS = "House 42, Secret Lane";
export const SECRET_UPI = "secret.host@testbank";

const shared = {
  title: "Test space",
  area: "saket",
  description: "A quiet room.",
  hourly_price_inr: "1,200",
  minimum_hours: "2",
  max_people: "4",
  overtime_price_inr: "1500",
  setup_time_paid: "no",
  parking: "street",
  has_ac: "yes",
  power_backup: "full",
  floor: "1",
  has_lift: "no",
  access_notes: "Stairs only",
  noise_notes: "Quiet after 8 pm",
  house_rules: "No smoking",
  address: SECRET_ADDRESS,
  landmark: "Near the park",
  pin_code: "110017",
  open_1: "on",
  opens_1: "600",
  closes_1: "1200",
};
export const podcastFields = {
  ...shared,
  mics: "3",
  seats: "4",
  cameras: "0",
  lights: "Two softboxes",
  soundproofing: "full",
  operator_included: "yes",
  file_delivery: "Shared folder the same day",
};
export const kitchenFields = {
  ...shared,
  stove: "gas",
  appliances: "Oven",
  utensils: "Pans and plates",
  natural_light: "good",
  crew_space: "Room for six",
  non_veg_allowed: "no",
  cleanup: "guest",
  security_deposit_inr: "2000",
};

export function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

export async function fillListing(host: User, id: string, changes: Record<string, string> = {}) {
  const parsed = parseListingForm("podcast", form({ ...podcastFields, ...changes }));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  await manage.updateListing(host, id, parsed.data);
}

export const photo = { large: Buffer.from("large"), small: Buffer.from("small"), width: 800, height: 600 };

/** A complete listing that is waiting for approval. */
export async function addPendingListing(host: User, changes: Record<string, string> = {}): Promise<string> {
  const id = await manage.createListing(host, { type: "podcast", title: "Test space", area: "saket" });
  await fillListing(host, id, changes);
  for (let count = 0; count < 3; count++) await manage.addPhoto(host, id, photo);
  await manage.savePaymentDetails(host, id, { upi_id: SECRET_UPI, upi_name: "Test Host" });
  await manage.submitListing(host, id);
  return id;
}
