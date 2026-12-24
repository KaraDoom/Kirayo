import "server-only";
import pg from "pg";
import { settings } from "../config/settings.ts";
import type { User } from "./auth.ts";
import { changeBooking } from "./bookings/manage.ts";
import { db, transaction, type Db } from "./db.ts";
import { queueEmail } from "./email/outbox.ts";
import { NotAllowedError, UserError } from "./errors.ts";
import { HOUR } from "./india-time.ts";
import { getListing } from "./listings/queries.ts";
import { cleanNote, isId } from "./notes.ts";
import { reasonLabel, reportReasons } from "./report-reasons.ts";

export type ReportKind = "listing" | "booking" | "damage";

const askDetails = "Say what happened";

async function insertReport(client: Db, reporter: User, kind: ReportKind, listingId: string, bookingId: string | null, reason: string, details: string) {
  await client.query("select pg_advisory_xact_lock(hashtext('reporter:' || $1))", [reporter.id]);
  const open = await client.query<{ total: number }>(
    "select count(*)::int as total from reports where reporter_id = $1 and closed_at is null",
    [reporter.id],
  );
  if (open.rows[0]!.total >= settings.reports.maxOpenPerPerson) {
    throw new UserError("You have a lot of open reports. Wait for Kirayo to answer them first.");
  }
  try {
    const { rows } = await client.query<{ id: string }>(
      "insert into reports (kind, listing_id, booking_id, reporter_id, reason, details) values ($1, $2, $3, $4, $5, $6) returning id",
      [kind, listingId, bookingId, reporter.id, reason, details],
    );
    await queueEmail(client, "admins", { subject: `New report: ${reasonLabel(reason)}`, text: "Someone reported a problem.", path: "/admin/reports" });
    return rows[0]!.id;
  } catch (error) {
    if (error instanceof pg.DatabaseError && error.code === "23505") {
      throw new UserError(kind === "damage" ? "Damage is already reported for this booking." : "You've already reported this. Kirayo is looking into it.");
    }
    throw error;
  }
}

export async function reportListing(reporter: User, listingId: string, reason: string, details: string): Promise<string> {
  if (!Object.hasOwn(reportReasons.listing, reason)) throw new UserError("Choose what's wrong.");
  const text = cleanNote(details, askDetails, 2000);
  const listing = await getListing(listingId, null);
  if (!listing) throw new NotAllowedError();
  return transaction((client) => insertReport(client, reporter, "listing", listingId, null, reason, text));
}

/** Either side of a booking can ask Kirayo to step in. */
export async function reportBooking(reporter: User, bookingId: string, reason: string, details: string): Promise<string> {
  const text = cleanNote(details, askDetails, 2000);
  return changeBooking(bookingId, (booking) => [booking.guest_id, booking.host_id].includes(reporter.id), async (client, booking) => {
    const reasons = booking.guest_id === reporter.id ? reportReasons.guest : reportReasons.host;
    if (!Object.hasOwn(reasons, reason)) throw new UserError("Choose what's wrong.");
    return insertReport(client, reporter, "booking", booking.listing_id, booking.id, reason, text);
  });
}

/** Damage can be reported from the start of the booking until 24 hours after its end. */
export const damageWindow = (booking: { starts_at: Date; ends_at: Date }) => ({
  from: booking.starts_at,
  to: new Date(booking.ends_at.getTime() + settings.damage.reportWithinHours * HOUR),
});

export async function reportDamage(host: User, bookingId: string, details: string): Promise<string> {
  const text = cleanNote(details, "Say what was damaged", 2000);
  return changeBooking(bookingId, (booking) => booking.host_id === host.id, async (client, booking, now) => {
    if (!["confirmed", "completed", "not_as_listed"].includes(booking.status)) throw new UserError("Damage can only be reported for a booking that took place.");
    const { from, to } = damageWindow(booking);
    if (now < from) throw new UserError("This booking hasn't started yet.");
    if (now > to) throw new UserError(`Damage has to be reported within ${settings.damage.reportWithinHours} hours of the end of the booking.`);
    return insertReport(client, host, "damage", booking.listing_id, booking.id, "damage", text);
  });
}

export async function assertCanAddReportPhoto(reporter: User, reportId: string): Promise<void> {
  if (!isId(reportId)) throw new NotAllowedError();
  const { rowCount } = await db().query("select 1 from reports where id = $1 and reporter_id = $2 and closed_at is null", [reportId, reporter.id]);
  if (!rowCount) throw new NotAllowedError();
}

export async function addReportPhoto(reporter: User, reportId: string, photo: { large: Buffer; small: Buffer }): Promise<void> {
  if (!isId(reportId)) throw new NotAllowedError();
  await transaction(async (client) => {
    const report = await client.query("select 1 from reports where id = $1 and reporter_id = $2 and closed_at is null for update", [reportId, reporter.id]);
    if (!report.rowCount) throw new NotAllowedError();
    const { rows } = await client.query<{ total: number }>("select count(*)::int as total from report_photos where report_id = $1", [reportId]);
    if (rows[0]!.total >= settings.reports.maxPhotos) throw new UserError(`A report can have up to ${settings.reports.maxPhotos} photos.`);
    await client.query("insert into report_photos (report_id, large, small) values ($1, $2, $3)", [reportId, photo.large, photo.small]);
  });
}

/** Only the person who reported it, and admins. */
export async function getReportPhoto(viewer: User, photoId: string, size: "large" | "small"): Promise<Buffer | null> {
  if (!isId(photoId)) return null;
  const { rows } = await db().query<{ bytes: Buffer }>(
    `select p.${size} as bytes from report_photos p join reports r on r.id = p.report_id where p.id = $1 and ($2 or r.reporter_id = $3)`,
    [photoId, viewer.is_admin, viewer.id],
  );
  return rows[0]?.bytes ?? null;
}

export type Report = {
  id: string;
  kind: ReportKind;
  reason: string;
  details: string;
  created_at: Date;
  answer: string | null;
  closed_at: Date | null;
  photos: string[];
};
const columns = `r.id, r.kind, r.reason, r.details, r.created_at, r.answer, r.closed_at,
  coalesce((select json_agg(p.id order by p.created_at) from report_photos p where p.report_id = r.id), '[]') as photos`;

export async function listOwnReports(reporter: User, bookingId: string): Promise<Report[]> {
  const { rows } = await db().query<Report>(
    `select ${columns} from reports r where r.booking_id = $1 and r.reporter_id = $2 order by r.created_at desc`,
    [bookingId, reporter.id],
  );
  return rows;
}

export type AdminReport = Report & {
  listing_id: string;
  listing_title: string;
  booking_id: string | null;
  reporter_id: string;
  reporter_name: string | null;
  host_id: string;
  host_name: string | null;
  guest_id: string | null;
  guest_name: string | null;
};

export async function listReports(admin: User, open: boolean): Promise<AdminReport[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<AdminReport>(
    `select ${columns}, r.listing_id, l.title as listing_title, r.booking_id, r.reporter_id, u.name as reporter_name,
            l.host_id, h.name as host_name, b.guest_id, g.name as guest_name
       from reports r join listings l on l.id = r.listing_id join users u on u.id = r.reporter_id join users h on h.id = l.host_id
       left join bookings b on b.id = r.booking_id left join users g on g.id = b.guest_id
      where (r.closed_at is null) = $1 order by ${open ? "r.created_at" : "r.closed_at desc"} limit 200`,
    [open],
  );
  return rows;
}

export async function closeReport(admin: User, reportId: string, answer: string): Promise<void> {
  if (!admin.is_admin || !isId(reportId)) throw new NotAllowedError();
  const text = cleanNote(answer, "Tell the person who reported it what you decided", 1000);
  await transaction(async (client) => {
    const { rows } = await client.query<{ reporter_id: string; booking_id: string | null }>(
      `update reports set answer = $2, closed_by = $3, closed_at = now() where id = $1 and closed_at is null
       returning reporter_id, booking_id`,
      [reportId, text, admin.id],
    );
    const report = rows[0];
    if (!report) throw new UserError("This report is already closed.");
    await queueEmail(client, { userId: report.reporter_id }, {
      subject: "Kirayo answered your report", text, path: report.booking_id ? `/bookings/${report.booking_id}` : "/account",
    });
  });
}
