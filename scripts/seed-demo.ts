import sharp from "sharp";
import type { User } from "../src/lib/auth.ts";
import { db } from "../src/lib/db.ts";
import { databaseUrl } from "../src/lib/env.ts";
import * as manage from "../src/lib/listings/manage.ts";
import { parseListingForm, type ListingType } from "../src/lib/listings/schema.ts";
import { processPhoto } from "../src/lib/photos.ts";

// Used by deployments: adds demo listings once, and does nothing on a real site.
const ifMissing = process.argv.includes("--if-missing");
const { hostname } = new URL(databaseUrl() ?? "postgres://missing");
const isLocal = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
if (!isLocal && process.env.SMS_PROVIDER !== "private-test") {
  console.log("Demo listings are only for a database on this computer or a private test site. None were added.");
  process.exit(ifMissing ? 0 : 1);
}
if (ifMissing) {
  const { rowCount } = await db().query("select 1 from listings where is_demo limit 1");
  if (rowCount) {
    console.log("Demo listings are already there");
    process.exit(0);
  }
}

const everyDay = Object.fromEntries(
  [0, 1, 2, 3, 4, 5, 6].flatMap((day) => [[`open_${day}`, "on"], [`opens_${day}`, "540"], [`closes_${day}`, "1260"]]),
);
const weekdaysOnly = Object.fromEntries(Object.entries(everyDay).filter(([name]) => !/_(0|6)$/.test(name)));

const common = {
  description: "A sample listing that shows how a finished page looks. The space, price and details are made up.",
  overtime_price_inr: "1500", setup_time_paid: "no", has_ac: "yes", power_backup: "full", parking: "street",
  floor: "2", has_lift: "yes", access_notes: "Sign in at the gate. The lift fits large cases.",
  noise_notes: "Quiet on weekdays. Some traffic after 6 pm.", house_rules: "No smoking.\nLeave the furniture where you found it.",
  address: "Demo address, not a real place", pin_code: "110001",
};
const podcast = {
  mics: "4", seats: "4", cameras: "3", lights: "Two softboxes and a key light", soundproofing: "full",
  operator_included: "yes", file_delivery: "Raw audio and video in a shared folder the same day.",
};
const kitchen = {
  stove: "both", appliances: "Oven, microwave, fridge, mixer", utensils: "Pans, knives, plates and plain props",
  natural_light: "good", crew_space: "Room for six behind the camera", non_veg_allowed: "no", cleanup: "guest",
  security_deposit_inr: "2000",
};

type Demo = { type: ListingType; status: "live" | "pending"; fields: Record<string, string> };
const demos: Demo[] = [
  { type: "podcast", status: "live", fields: { title: "Demo four-mic podcast room", area: "golf-course-road", hourly_price_inr: "1800", minimum_hours: "2", max_people: "5", ...podcast, ...everyDay, charge_label_0: "Same-day edit", charge_amount_0: "2500", charge_unit_0: "booking" } },
  { type: "podcast", status: "live", fields: { title: "Demo audio booth for two", area: "hauz-khas", hourly_price_inr: "900", minimum_hours: "1", max_people: "2", ...podcast, mics: "2", seats: "2", cameras: "0", operator_included: "no", ...weekdaysOnly } },
  { type: "podcast", status: "live", fields: { title: "Demo video podcast set", area: "cyber-city", hourly_price_inr: "2500", minimum_hours: "2", max_people: "6", ...podcast, cameras: "4", ...everyDay } },
  { type: "kitchen", status: "live", fields: { title: "Demo daylight kitchen", area: "greater-kailash", hourly_price_inr: "2200", minimum_hours: "3", max_people: "8", ...kitchen, ...everyDay, charge_label_0: "Cleaning", charge_amount_0: "500", charge_unit_0: "booking", charge_required_0: "yes", charge_label_1: "Food stylist's table", charge_amount_1: "300", charge_unit_1: "hour" } },
  { type: "kitchen", status: "live", fields: { title: "Demo home kitchen for reels", area: "dlf-phase-4", hourly_price_inr: "1400", minimum_hours: "2", max_people: "5", ...kitchen, stove: "gas", security_deposit_inr: "", non_veg_allowed: "yes", ...weekdaysOnly } },
  { type: "kitchen", status: "pending", fields: { title: "Demo island kitchen", area: "vasant-kunj", hourly_price_inr: "3000", minimum_hours: "2", max_people: "10", ...kitchen, ...everyDay } },
];

const grounds = ["#e9e7e2", "#c9efea", "#2b2b2b"];
async function demoPhoto(type: ListingType, index: number) {
  const ink = index === 2 ? "#fdfdfb" : "#141414";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
    <rect width="1600" height="1200" fill="${grounds[index]}"/>
    <g fill="${ink}" font-family="Helvetica, Arial, sans-serif" font-weight="700" letter-spacing="-4">
      <text x="110" y="880" font-size="150">Demo photo</text>
      <text x="110" y="1050" font-size="150">${type === "podcast" ? "Podcast room" : "Kitchen studio"}</text>
      <text x="1490" y="230" font-size="150" text-anchor="end">${index + 1}</text>
    </g></svg>`;
  return processPhoto(await sharp(Buffer.from(svg)).png().toBuffer());
}

const { rows } = await db().query<User>(
  `insert into users (phone, name, email) values ('+916000000000', 'Demo host', 'demo-host@example.com')
   on conflict (phone) do update set name = excluded.name
   returning id, phone, name, email, is_admin`,
);
const host = rows[0]!;
await db().query("delete from bookings b using listings l where l.id = b.listing_id and l.host_id = $1 and l.is_demo", [host.id]);
await db().query("delete from listings where host_id = $1 and is_demo", [host.id]);

for (const { type, status, fields } of demos) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...common, ...fields })) form.set(name, value);
  const parsed = parseListingForm(type, form);
  if (!parsed.ok) throw new Error(`${fields.title}: ${JSON.stringify(parsed.errors)}`);
  const id = await manage.createListing(host, { type, title: parsed.data.title, area: parsed.data.area });
  await db().query("update listings set is_demo = true where id = $1", [id]);
  await manage.updateListing(host, id, parsed.data);
  for (let index = 0; index < 3; index++) await manage.addPhoto(host, id, await demoPhoto(type, index));
  await manage.savePaymentDetails(host, id, { upi_id: "demo.host@example", upi_name: "Demo host" });
  await manage.submitListing(host, id);
  // Demo listings skip the checks, so they never carry a "Visited by Kirayo" date.
  if (status === "live") await db().query("update listings set status = 'live' where id = $1", [id]);
}
console.log(`Added ${demos.length} demo listings`);
await db().end();
