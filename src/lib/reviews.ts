import "server-only";
import type { User } from "./auth.ts";
import { assertStatus, changeBooking, isGuest } from "./bookings/manage.ts";
import { db } from "./db.ts";
import { NotAllowedError, UserError } from "./errors.ts";
import { cleanNote, isId } from "./notes.ts";

export async function writeReview(guest: User, bookingId: string, rating: number, body: string): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new UserError("Choose a rating from 1 to 5.");
  const text = cleanNote(body, "Say what the space was like", 1000);
  await changeBooking(bookingId, isGuest(guest), async (client, booking) => {
    assertStatus(booking, "completed");
    const { rowCount } = await client.query(
      "insert into reviews (booking_id, rating, body) values ($1, $2, $3) on conflict (booking_id) do nothing",
      [bookingId, rating, text],
    );
    if (!rowCount) throw new UserError("You've already reviewed this booking.");
  });
}

export type Review = { id: string; rating: number; body: string; created_at: Date; first_name: string };

const columns = `r.id, r.rating, r.body, r.created_at, split_part(coalesce(g.name, 'Guest'), ' ', 1) as first_name`;
const from = "from reviews r join bookings b on b.id = r.booking_id join users g on g.id = b.guest_id";

/** Reviews anyone can read, with the guest's first name only. */
export async function listReviews(listingId: string): Promise<Review[]> {
  if (!isId(listingId)) return [];
  const { rows } = await db().query<Review>(
    `select ${columns} ${from} where b.listing_id = $1 and r.hidden_at is null order by r.created_at desc limit 50`,
    [listingId],
  );
  return rows;
}

/** The review of one booking. The page that shows it has already checked who may see the booking. */
export async function getBookingReview(bookingId: string): Promise<Review | null> {
  const { rows } = await db().query<Review>(`select ${columns} ${from} where r.booking_id = $1`, [bookingId]);
  return rows[0] ?? null;
}

export type AdminReview = Review & { booking_id: string; listing_title: string; hidden_at: Date | null };

export async function listAllReviews(admin: User): Promise<AdminReview[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  const { rows } = await db().query<AdminReview>(
    `select ${columns}, r.booking_id, r.hidden_at, l.title as listing_title ${from} join listings l on l.id = b.listing_id
      order by r.created_at desc limit 100`,
  );
  return rows;
}

export async function setReviewHidden(admin: User, reviewId: string, hidden: boolean): Promise<void> {
  if (!admin.is_admin || !isId(reviewId)) throw new NotAllowedError();
  await db().query(
    "update reviews set hidden_at = case when $2 then now() end, hidden_by = case when $2 then $3::uuid end where id = $1",
    [reviewId, hidden, admin.id],
  );
}
