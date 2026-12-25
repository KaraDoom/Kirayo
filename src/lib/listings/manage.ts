import "server-only";
import type { PoolClient } from "pg";
import type { User } from "../auth.ts";
import { transaction } from "../db.ts";
import { queueEmail } from "../email/outbox.ts";
import { NotAllowedError, UserError } from "../errors.ts";
import { settings } from "../../config/settings.ts";
import { getManagedListing, type ManagedListing } from "./queries.ts";
import { missingFields, type ListingInput, type ListingType } from "./schema.ts";

/** Locks the listing, so two changes at the same moment happen one after the other. */
export async function lockListing(client: PoolClient, id: string, actor: User): Promise<ManagedListing> {
  // Checked first, so nobody can hold a lock on a listing they can't manage.
  if (!(await getManagedListing(id, actor, client))) throw new NotAllowedError();
  await client.query("select 1 from listings where id = $1 for update", [id]);
  const listing = await getManagedListing(id, actor, client);
  if (!listing) throw new NotAllowedError();
  return listing;
}

export function assertEditable(listing: ManagedListing, actor: User) {
  if (!actor.is_admin && (listing.status === "paused" || listing.status === "removed")) {
    throw new UserError(`This listing is ${listing.status}. Contact Kirayo to change it.`);
  }
}

/**
 * Runs after every content change. An admin approves each version, so a host's
 * change takes a live listing back to the approval queue.
 */
async function contentChanged(client: PoolClient, id: string, actor: User) {
  await client.query(
    `update listings
        set version = version + 1, updated_at = now(),
            submitted_at = case when status = 'live' and not $2 then now() else submitted_at end,
            status = case when status = 'live' and not $2 then 'pending' else status end
      where id = $1`,
    [id, actor.is_admin],
  );
  const listing = await getManagedListing(id, actor, client);
  if (listing && (listing.status === "live" || listing.status === "pending")) {
    const missing = missingFields(listing);
    if (missing.length > 0) {
      throw new UserError(`This listing has been sent for approval, so it still needs: ${missing.join(", ")}.`);
    }
  }
}

/** A check that no longer holds is cleared, and a live listing goes back to the queue. */
export async function clearChecks(client: PoolClient, listingIds: string[], keys: string[]) {
  await client.query("delete from listing_checks where listing_id = any($1) and check_key = any($2)", [listingIds, keys]);
  await client.query(
    `update listings
        set version = version + 1, updated_at = now(),
            visited_on = case when 'space_visited' = any($2) then null else visited_on end,
            submitted_at = case when status = 'live' then now() else submitted_at end,
            status = case when status = 'live' then 'pending' else status end
      where id = any($1)`,
    [listingIds, keys],
  );
}

export type NewListing = { type: ListingType; title: string; area: string };

export async function createListing(actor: User, listing: NewListing, forHost?: { phone: string; name: string }): Promise<string> {
  if (forHost && !actor.is_admin) throw new NotAllowedError();
  return transaction(async (client) => {
    let hostId = actor.id;
    if (forHost) {
      // An existing account keeps the name its owner chose.
      const { rows } = await client.query<{ id: string; status: string }>(
        `insert into users (phone, name) values ($1, $2)
         on conflict (phone) do update set name = coalesce(users.name, excluded.name)
         returning id, status`,
        [forHost.phone, forHost.name],
      );
      if (rows[0]!.status !== "active") throw new UserError("That host's account is paused or removed.");
      hostId = rows[0]!.id;
    }
    const { rows } = await client.query<{ id: string }>(
      "insert into listings (host_id, created_by, type, title, area) values ($1, $2, $3, $4, $5) returning id",
      [hostId, actor.id, listing.type, listing.title, listing.area],
    );
    return rows[0]!.id;
  });
}

const columns = [
  "title", "area", "description", "hourly_price_inr", "minimum_hours", "max_people", "overtime_price_inr",
  "security_deposit_inr", "setup_time_paid", "parking", "has_ac", "power_backup", "floor", "has_lift",
  "access_notes", "noise_notes", "house_rules",
] as const satisfies readonly (keyof ListingInput)[];

export async function updateListing(actor: User, id: string, input: ListingInput): Promise<void> {
  if (!input.address !== !input.pin_code) throw new UserError("Enter the address and the PIN code together.");
  await transaction(async (client) => {
    const before = await lockListing(client, id, actor);
    assertEditable(before, actor);

    await client.query(
      `update listings set ${columns.map((column, index) => `${column} = $${index + 3}`).join(", ")}, details = $2
        where id = $1`,
      [id, JSON.stringify(input.details), ...columns.map((column) => input[column])],
    );

    await client.query("delete from listing_hours where listing_id = $1", [id]);
    for (const day of input.hours) {
      await client.query("insert into listing_hours values ($1, $2, $3, $4)", [id, day.weekday, day.opens_min, day.closes_min]);
    }
    await client.query("delete from listing_charges where listing_id = $1", [id]);
    for (const [position, charge] of input.charges.entries()) {
      await client.query("insert into listing_charges values ($1, $2, $3, $4, $5, $6)", [
        id, position, charge.label, charge.amount_inr, charge.unit, charge.is_required,
      ]);
    }

    if (input.address && input.pin_code) {
      await client.query(
        `insert into listing_addresses values ($1, $2, $3, $4)
         on conflict (listing_id) do update set address = $2, landmark = $3, pin_code = $4`,
        [id, input.address, input.landmark, input.pin_code],
      );
    } else {
      await client.query("delete from listing_addresses where listing_id = $1", [id]);
    }

    const moved = before.address !== input.address || before.pin_code !== input.pin_code || before.area !== input.area;
    if (moved) await clearChecks(client, [id], ["right_to_rent_seen", "space_visited"]);
    await contentChanged(client, id, actor);
  });
}

export async function savePaymentDetails(actor: User, listingId: string, upi: { upi_id: string; upi_name: string }): Promise<void> {
  await transaction(async (client) => {
    const listing = await getManagedListing(listingId, actor, client);
    if (!listing) throw new NotAllowedError();
    assertEditable(listing, actor);
    // All of the host's listings, in a fixed order, so two changes at once can't block each other.
    const { rows } = await client.query<{ id: string }>(
      "select id from listings where host_id = $1 order by id for update",
      [listing.host_id],
    );
    const { rows: current } = await client.query<{ upi_id: string; upi_name: string }>(
      "select upi_id, upi_name from host_payment_details where user_id = $1",
      [listing.host_id],
    );
    if (current[0]?.upi_id === upi.upi_id && current[0].upi_name === upi.upi_name) return;
    await client.query(
      `insert into host_payment_details (user_id, upi_id, upi_name) values ($1, $2, $3)
       on conflict (user_id) do update set upi_id = $2, upi_name = $3, updated_at = now()`,
      [listing.host_id, upi.upi_id, upi.upi_name],
    );
    await clearChecks(client, rows.map((row) => row.id), ["upi_name_matches"]);
  });
}

export async function addPhoto(
  actor: User,
  listingId: string,
  photo: { large: Buffer; small: Buffer; width: number; height: number },
): Promise<void> {
  await transaction(async (client) => {
    const listing = await lockListing(client, listingId, actor);
    assertEditable(listing, actor);
    if (listing.photo_count >= settings.listing.maxPhotos) {
      throw new UserError(`A listing can have up to ${settings.listing.maxPhotos} photos.`);
    }
    await client.query(
      `insert into listing_photos (listing_id, position, width, height, large, small)
       select $1, coalesce(max(position), 0) + 1, $2, $3, $4, $5 from listing_photos where listing_id = $1`,
      [listingId, photo.width, photo.height, photo.large, photo.small],
    );
    await contentChanged(client, listingId, actor);
  });
}

export async function removePhoto(actor: User, listingId: string, photoId: string): Promise<void> {
  await transaction(async (client) => {
    assertEditable(await lockListing(client, listingId, actor), actor);
    const { rowCount } = await client.query("delete from listing_photos where id = $1 and listing_id = $2", [photoId, listingId]);
    if (rowCount) await contentChanged(client, listingId, actor);
  });
}

export async function makeCoverPhoto(actor: User, listingId: string, photoId: string): Promise<void> {
  await transaction(async (client) => {
    assertEditable(await lockListing(client, listingId, actor), actor);
    const { rowCount } = await client.query(
      `update listing_photos
          set position = (select min(position) - 1 from listing_photos where listing_id = $2)
        where id = $1 and listing_id = $2`,
      [photoId, listingId],
    );
    if (rowCount) await contentChanged(client, listingId, actor);
  });
}

export async function submitListing(actor: User, id: string): Promise<void> {
  await transaction(async (client) => {
    const listing = await lockListing(client, id, actor);
    if (listing.status !== "draft" && listing.status !== "changes_needed") {
      throw new UserError("This listing has already been sent for approval.");
    }
    const missing = missingFields(listing);
    if (missing.length > 0) throw new UserError(`Still needed: ${missing.join(", ")}.`);
    await client.query("update listings set status = 'pending', submitted_at = now(), updated_at = now() where id = $1", [id]);
    await queueEmail(client, "admins", {
      subject: `${listing.title} is waiting for approval`, text: "A host sent a listing for approval.", path: `/admin/listings/${id}`,
    });
  });
}
