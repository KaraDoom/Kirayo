import "server-only";
import type { User } from "./auth.ts";
import { countAdminBookings } from "./bookings/admin.ts";
import { settleAllDeadlines } from "./bookings/deadlines.ts";
import { db } from "./db.ts";
import { addFeesDue } from "./fees.ts";
import { countByStatus } from "./listings/admin.ts";

/** How much is waiting for an admin, one number for each kind of work. */
export async function getAdminWork(admin: User) {
  const listings = await countByStatus(admin);
  await settleAllDeadlines();
  await addFeesDue();
  const [bookings, rest] = await Promise.all([
    countAdminBookings(admin),
    db().query<{ reports: number; fees: number }>(
      `select (select count(*)::int from reports where closed_at is null) as reports,
              (select count(*)::int from host_fees where status = 'due') as fees`,
    ),
  ]);
  return { listings, bookings, ...rest.rows[0]! };
}
