import "server-only";
import type { PoolClient } from "pg";
import { transaction } from "../db.ts";
import { emailAboutBooking, type BookingEventName } from "./emails.ts";

/**
 * Closes every request and unpaid advance whose time has passed. It runs before
 * each booking is read or changed, so nothing depends on a scheduled job.
 */
export async function settleDeadlines(client: PoolClient, listingId?: string): Promise<void> {
  const { rows } = await client.query<{ id: string; status: "expired" | "released" }>(
    `update bookings b
        set status = case when b.status = 'requested' then 'expired' else 'released' end, closed_at = clock_timestamp()
      where b.id in (
        select id from bookings
         where ((status = 'requested' and reply_by <= clock_timestamp())
             or (status = 'accepted' and pay_by <= clock_timestamp()))
           and ($1::uuid is null or listing_id = $1)
         order by id for update skip locked)
      returning b.id, b.status`,
    [listingId ?? null],
  );
  if (rows.length === 0) return;
  await client.query("delete from listing_holds where booking_id = any($1)", [rows.map((row) => row.id)]);
  for (const row of rows) await recordEvent(client, row.id, row.status, null);
}

export const settleAllDeadlines = () => transaction((client) => settleDeadlines(client));

/** Every step on a booking goes through here, so none can skip its history or its emails. */
export async function recordEvent(client: PoolClient, bookingId: string, event: BookingEventName, actorId: string | null, note?: string | null) {
  await client.query("insert into booking_events (booking_id, event, actor_id, note) values ($1, $2, $3, $4)", [
    bookingId, event, actorId, note ?? null,
  ]);
  await emailAboutBooking(client, bookingId, event);
}
