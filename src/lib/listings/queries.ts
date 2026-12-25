import "server-only";
import type { User } from "../auth.ts";
import { db, type Db } from "../db.ts";
import { isId } from "../notes.ts";
import { settleAllDeadlines } from "../bookings/deadlines.ts";
import { startTimes } from "../bookings/rules.ts";
import { weekdayOf } from "../format.ts";
import { addDays, indiaTime } from "../india-time.ts";
import { settings } from "../../config/settings.ts";
import type { Charge, Hours, KitchenDetails, ListingStatus, ListingType, PodcastDetails } from "./schema.ts";

type Details = { type: "podcast"; details: PodcastDetails } | { type: "kitchen"; details: KitchenDetails };

/** Everything the public may see. The address and UPI details are never here. */
export type Listing = Details & {
  id: string;
  status: ListingStatus;
  is_demo: boolean;
  title: string;
  area: string;
  description: string | null;
  hourly_price_inr: number | null;
  minimum_hours: number | null;
  max_people: number | null;
  overtime_price_inr: number | null;
  security_deposit_inr: number;
  setup_time_paid: boolean | null;
  parking: "none" | "street" | "free" | "paid" | null;
  has_ac: boolean | null;
  power_backup: "none" | "partial" | "full" | null;
  floor: number | null;
  has_lift: boolean | null;
  access_notes: string | null;
  noise_notes: string | null;
  house_rules: string | null;
  visited_on: string | null;
  hours: Hours[];
  charges: Charge[];
  photos: { id: string; width: number; height: number }[];
};

const publicColumns = `
  l.id, l.type, l.status, l.is_demo, l.title, l.area, l.description, l.hourly_price_inr, l.minimum_hours,
  l.max_people, l.overtime_price_inr, l.security_deposit_inr, l.setup_time_paid, l.parking, l.has_ac,
  l.power_backup, l.floor, l.has_lift, l.access_notes, l.noise_notes, l.house_rules, l.details, l.visited_on,
  coalesce((select json_agg(json_build_object('weekday', h.weekday, 'opens_min', h.opens_min, 'closes_min', h.closes_min)
                            order by h.weekday)
              from listing_hours h where h.listing_id = l.id), '[]') as hours,
  coalesce((select json_agg(json_build_object('label', c.label, 'amount_inr', c.amount_inr, 'unit', c.unit,
                                              'is_required', c.is_required) order by c.position)
              from listing_charges c where c.listing_id = l.id), '[]') as charges,
  coalesce((select json_agg(json_build_object('id', p.id, 'width', p.width, 'height', p.height) order by p.position)
              from listing_photos p where p.listing_id = l.id), '[]') as photos`;

/** A paused or removed host's listings are hidden without changing them. */
const hostIsActive = "exists (select 1 from users h where h.id = l.host_id and h.status = 'active')";

const canManage = (user: User | null, hostId: string) => !!user && (user.is_admin || user.id === hostId);

/** A live listing for anyone, or any listing for its host and admins. */
export async function getListing(id: string, viewer: User | null): Promise<Listing | null> {
  if (!isId(id)) return null;
  const { rows } = await db().query<Listing & { host_id: string; is_public: boolean }>(
    `select ${publicColumns}, l.host_id, l.status = 'live' and ${hostIsActive} as is_public from listings l where l.id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  const { host_id, is_public, ...listing } = rows[0];
  return is_public || canManage(viewer, host_id) ? (listing as Listing) : null;
}

export type ManagedListing = Listing & {
  host_id: string;
  version: number;
  submitted_at: Date | null;
  photo_count: number;
  address: string | null;
  landmark: string | null;
  pin_code: string | null;
  has_address: boolean;
  upi_id: string | null;
  upi_name: string | null;
  has_payment_details: boolean;
  last_note: string | null;
};

/** The full record with address and UPI details, for its host and admins only. */
export async function getManagedListing(id: string, viewer: User, client: Db = db()): Promise<ManagedListing | null> {
  if (!isId(id)) return null;
  const { rows } = await client.query<ManagedListing>(
    `select ${publicColumns}, l.host_id, l.version, l.submitted_at,
            (select count(*)::int from listing_photos p where p.listing_id = l.id) as photo_count,
            a.address, a.landmark, a.pin_code, a.listing_id is not null as has_address,
            pay.upi_id, pay.upi_name, pay.user_id is not null as has_payment_details,
            (select d.note from listing_decisions d where d.listing_id = l.id order by d.decided_at desc limit 1) as last_note
       from listings l
       left join listing_addresses a on a.listing_id = l.id
       left join host_payment_details pay on pay.user_id = l.host_id
      where l.id = $1`,
    [id],
  );
  return rows[0] && canManage(viewer, rows[0].host_id) ? rows[0] : null;
}

export type ListingCard = {
  id: string;
  type: ListingType;
  is_demo: boolean;
  title: string;
  area: string;
  hourly_price_inr: number;
  minimum_hours: number;
  max_people: number;
  visited_on: string | null;
  photo_id: string | null;
};

export type SearchFilters = {
  type?: ListingType;
  area?: string;
  /** "YYYY-MM-DD" in India. */
  date?: string;
  maxPrice?: number;
  page?: number;
};

/** Live listings with at least one start time left for their shortest booking. */
async function listingsFreeOn(date: string): Promise<string[]> {
  await settleAllDeadlines();
  const { rows } = await db().query<{ id: string; type: ListingType; minimum_hours: number; hours: Hours; busy: { from: string; to: string }[] }>(
    `select l.id, l.type, l.minimum_hours,
            json_build_object('weekday', h.weekday, 'opens_min', h.opens_min, 'closes_min', h.closes_min) as hours,
            coalesce((select json_agg(json_build_object('from', lower(o.during), 'to', upper(o.during)))
                        from listing_holds o where o.listing_id = l.id and o.during && tstzrange($2, $3)), '[]') as busy
       from listings l join listing_hours h on h.listing_id = l.id and h.weekday = $1 where l.status = 'live'`,
    [weekdayOf(date), indiaTime(date, 0), indiaTime(addDays(date, 2), 0)],
  );
  const now = new Date();
  return rows
    .filter((row) => {
      const busy = row.busy.map((hold) => ({ from: new Date(hold.from), to: new Date(hold.to) }));
      return startTimes({ type: row.type, hours: [row.hours] }, date, row.minimum_hours, busy, now).length > 0;
    })
    .map((row) => row.id);
}

export async function searchListings(filters: SearchFilters): Promise<{ total: number; cards: ListingCard[] }> {
  const values: unknown[] = [];
  const where = ["l.status = 'live'", hostIsActive];
  const add = (condition: (placeholder: string) => string, value: unknown) => {
    values.push(value);
    where.push(condition(`$${values.length}`));
  };
  if (filters.type) add((p) => `l.type = ${p}`, filters.type);
  if (filters.area) add((p) => `l.area = ${p}`, filters.area);
  if (filters.maxPrice) add((p) => `l.hourly_price_inr <= ${p}`, filters.maxPrice);
  if (filters.date) add((p) => `l.id = any(${p})`, await listingsFreeOn(filters.date));
  const condition = where.join(" and ");
  const count = await db().query<{ total: number }>(
    `select count(*)::int as total from listings l where ${condition}`,
    values,
  );
  const limit = settings.listing.resultsPerPage;
  const { rows } = await db().query<ListingCard>(
    `select l.id, l.type, l.is_demo, l.title, l.area, l.hourly_price_inr, l.minimum_hours, l.max_people, l.visited_on,
            (select p.id from listing_photos p where p.listing_id = l.id order by p.position limit 1) as photo_id
       from listings l where ${condition}
      order by l.hourly_price_inr, l.id
      limit ${limit} offset $${values.length + 1}`,
    [...values, ((filters.page ?? 1) - 1) * limit],
  );
  return { total: count.rows[0]!.total, cards: rows };
}

/** How many live spaces there are, for the links on the home page. Areas with the most come first. */
export async function countLiveListings(): Promise<{ byType: Record<ListingType, number>; areas: { slug: string; total: number }[] }> {
  const { rows } = await db().query<{ type: ListingType; area: string; total: number }>(
    `select l.type, l.area, count(*)::int as total from listings l where l.status = 'live' and ${hostIsActive} group by l.type, l.area`,
  );
  const byType = { podcast: 0, kitchen: 0 };
  const byArea = new Map<string, number>();
  for (const { type, area, total } of rows) {
    byType[type] += total;
    byArea.set(area, (byArea.get(area) ?? 0) + total);
  }
  const areas = [...byArea].map(([slug, total]) => ({ slug, total })).sort((a, b) => b.total - a.total || a.slug.localeCompare(b.slug));
  return { byType, areas };
}

export async function getPhoto(id: string, size: "large" | "small", viewer: () => Promise<User | null>) {
  if (!isId(id)) return null;
  const { rows } = await db().query<{ bytes: Buffer; status: ListingStatus; host_id: string }>(
    `select p.${size} as bytes, l.status, l.host_id
       from listing_photos p join listings l on l.id = p.listing_id where p.id = $1`,
    [id],
  );
  const photo = rows[0];
  if (!photo) return null;
  const isPublic = photo.status === "live";
  if (!isPublic && !canManage(await viewer(), photo.host_id)) return null;
  return { bytes: photo.bytes, isPublic };
}

export type ListingRow = {
  id: string;
  type: ListingType;
  status: ListingStatus;
  is_demo: boolean;
  title: string;
  area: string;
  hourly_price_inr: number | null;
  submitted_at: Date | null;
  last_note: string | null;
};

const rowColumns = `l.id, l.type, l.status, l.is_demo, l.title, l.area, l.hourly_price_inr, l.submitted_at,
  (select d.note from listing_decisions d where d.listing_id = l.id order by d.decided_at desc limit 1) as last_note`;

export async function listHostListings(host: User): Promise<ListingRow[]> {
  const { rows } = await db().query<ListingRow>(
    `select ${rowColumns} from listings l where l.host_id = $1 and l.status <> 'removed' order by l.created_at desc`,
    [host.id],
  );
  return rows;
}
