import "server-only";
import type { User } from "../auth.ts";
import { db, transaction } from "../db.ts";
import { queueEmail } from "../email/outbox.ts";
import { NotAllowedError, UserError } from "../errors.ts";
import { isCalendarDate, todayInIndia } from "../format.ts";
import { lockListing } from "./manage.ts";
import { aadhaarProblem, missingFields, type ListingStatus, type ListingType } from "./schema.ts";

export const checks = {
  phone_verified: "Phone verified",
  id_seen: "ID seen",
  right_to_rent_seen: "Right to rent seen",
  upi_name_matches: "UPI name matches",
  space_visited: "Space visited",
} as const;
export type CheckKey = keyof typeof checks;
export const checkKeys = Object.keys(checks) as CheckKey[];

function assertAdmin(actor: User) {
  if (!actor.is_admin) throw new NotAllowedError();
}

export type ReviewRow = {
  id: string;
  type: ListingType;
  status: ListingStatus;
  is_demo: boolean;
  title: string;
  area: string;
  host_name: string | null;
  submitted_at: Date | null;
  checks_passed: number;
};

export async function listForReview(actor: User, status: ListingStatus): Promise<ReviewRow[]> {
  assertAdmin(actor);
  const { rows } = await db().query<ReviewRow>(
    `select l.id, l.type, l.status, l.is_demo, l.title, l.area, u.name as host_name, l.submitted_at,
            (select count(*)::int from listing_checks c where c.listing_id = l.id and c.passed) as checks_passed
       from listings l join users u on u.id = l.host_id
      where l.status = $1 order by l.submitted_at nulls last, l.created_at`,
    [status],
  );
  return rows;
}

export async function countByStatus(actor: User): Promise<Partial<Record<ListingStatus, number>>> {
  assertAdmin(actor);
  const { rows } = await db().query<{ status: ListingStatus; total: number }>(
    "select status, count(*)::int as total from listings group by status",
  );
  return Object.fromEntries(rows.map((row) => [row.status, row.total]));
}

export type SavedCheck = { check_key: CheckKey; passed: boolean; checked_at: Date; checked_by_name: string | null };
export type Review = {
  checks: SavedCheck[];
  host: { name: string | null; phone: string; email: string | null; phone_verified_at: Date | null };
};

export async function getReview(actor: User, listingId: string): Promise<Review> {
  assertAdmin(actor);
  const saved = await db().query<SavedCheck>(
    `select c.check_key, c.passed, c.checked_at, u.name as checked_by_name
       from listing_checks c join users u on u.id = c.checked_by where c.listing_id = $1`,
    [listingId],
  );
  const host = await db().query<Review["host"]>(
    `select u.name, u.phone, u.email, u.phone_verified_at
       from listings l join users u on u.id = l.host_id where l.id = $1`,
    [listingId],
  );
  if (!host.rows[0]) throw new NotAllowedError();
  return { checks: saved.rows, host: host.rows[0] };
}

/** Saves the checklist. Date and admin are recorded only for answers that changed. */
export async function saveChecks(
  actor: User,
  listingId: string,
  passed: Record<CheckKey, boolean>,
  visitedOn: string | null,
  version: number,
): Promise<void> {
  assertAdmin(actor);
  if (passed.space_visited) {
    if (!visitedOn || !isCalendarDate(visitedOn)) throw new UserError("Enter the date the space was visited.");
    if (visitedOn > todayInIndia()) throw new UserError("The visit date can't be in the future.");
  }
  await transaction(async (client) => {
    const listing = await lockListing(client, listingId, actor);
    assertSameVersion(listing.version, version);
    if (passed.upi_name_matches && !listing.has_payment_details) {
      throw new UserError("The host hasn't added UPI details yet, so the name can't be checked.");
    }
    for (const key of checkKeys) {
      await client.query(
        `insert into listing_checks (listing_id, check_key, passed, checked_by) values ($1, $2, $3, $4)
         on conflict (listing_id, check_key) do update set passed = $3, checked_by = $4, checked_at = now()
          where listing_checks.passed <> $3`,
        [listingId, key, passed[key], actor.id],
      );
    }
    const all = checkKeys.every((key) => passed[key]);
    await client.query(
      `update listings
          set visited_on = $2,
              submitted_at = case when status = 'live' and not $3 then now() else submitted_at end,
              status = case when status = 'live' and not $3 then 'pending' else status end
        where id = $1`,
      [listingId, passed.space_visited ? visitedOn : null, all],
    );
  });
}

function assertSameVersion(current: number, seen: number) {
  if (current !== seen) {
    throw new UserError("This listing changed after you opened it. Reload the page and look again.");
  }
}

export async function approveListing(actor: User, listingId: string, version: number): Promise<void> {
  assertAdmin(actor);
  await transaction(async (client) => {
    const listing = await lockListing(client, listingId, actor);
    if (listing.status !== "pending") throw new UserError("Only a listing waiting for approval can be approved.");
    assertSameVersion(listing.version, version);
    const missing = missingFields(listing);
    if (missing.length > 0) throw new UserError(`Still needed: ${missing.join(", ")}.`);
    const { rows } = await client.query<{ total: number }>(
      "select count(*)::int as total from listing_checks where listing_id = $1 and passed",
      [listingId],
    );
    if (rows[0]!.total !== checkKeys.length) throw new UserError("Finish and save all five checks before approving.");
    await client.query("update listings set status = 'live', approved_at = now(), updated_at = now() where id = $1", [listingId]);
    await client.query("insert into listing_decisions (listing_id, decision, decided_by) values ($1, 'approved', $2)", [
      listingId, actor.id,
    ]);
    await queueEmail(client, { userId: listing.host_id }, {
      subject: `${listing.title} is live`, text: "Kirayo approved your listing. Guests can now find it and send requests.", path: `/spaces/${listingId}`,
    });
  });
}

/** Sends a waiting listing back to its host, or takes a live one down, with a reason. */
export async function requestChanges(actor: User, listingId: string, note: string): Promise<void> {
  assertAdmin(actor);
  const reason = note.trim();
  if (reason.length < 5 || reason.length > 1000) throw new UserError("Tell the host what to change, in 5 to 1,000 characters.");
  const problem = aadhaarProblem(reason);
  if (problem) throw new UserError(problem);
  await transaction(async (client) => {
    const listing = await lockListing(client, listingId, actor);
    if (listing.status !== "pending" && listing.status !== "live") {
      throw new UserError("Only a waiting or live listing can be sent back.");
    }
    await client.query("update listings set status = 'changes_needed', updated_at = now() where id = $1", [listingId]);
    await client.query(
      "insert into listing_decisions (listing_id, decision, note, decided_by) values ($1, 'changes_needed', $2, $3)",
      [listingId, reason, actor.id],
    );
    await queueEmail(client, { userId: listing.host_id }, {
      subject: `Changes needed for ${listing.title}`, text: `Kirayo asked: ${reason}`, path: `/host/listings/${listingId}`,
    });
  });
}

/** Ends a pause after a review. Goes live only if the checks and details still stand. */
export async function resumeListing(actor: User, listingId: string): Promise<void> {
  assertAdmin(actor);
  await transaction(async (client) => {
    const listing = await lockListing(client, listingId, actor);
    if (listing.status !== "paused") throw new UserError("This listing isn't paused.");
    const { rows } = await client.query<{ total: number }>(
      "select count(*)::int as total from listing_checks where listing_id = $1 and passed",
      [listingId],
    );
    const ready = rows[0]!.total === checkKeys.length && missingFields(listing).length === 0;
    await client.query(
      `update listings set status = $2, host_cancellations = 0, updated_at = now(),
              submitted_at = case when $2 = 'pending' then now() else submitted_at end where id = $1`,
      [listingId, ready ? "live" : "pending"],
    );
    await client.query("insert into listing_decisions (listing_id, decision, decided_by) values ($1, 'resumed', $2)", [listingId, actor.id]);
  });
}
