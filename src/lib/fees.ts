import "server-only";
import { settings } from "../config/settings.ts";
import type { User } from "./auth.ts";
import { db } from "./db.ts";
import { NotAllowedError, UserError } from "./errors.ts";
import { isCalendarDate, todayInIndia } from "./format.ts";
import { cleanNote, isId } from "./notes.ts";

const { monthlyFeeInr, startsAfterCompletedBookings } = settings.hostPlan;

/**
 * Adds a row for each month a host owes. The first month starts on the day
 * their second booking was completed. Hosts with nothing live aren't charged
 * for new months. Safe to run at any time and by two people at once.
 */
export async function addFeesDue(hostId?: string): Promise<void> {
  await db().query(
    `with counted as (
       select l.host_id, (b.closed_at at time zone 'Asia/Kolkata')::date as day,
              row_number() over (partition by l.host_id order by b.closed_at, b.id) as nth
         from bookings b join listings l on l.id = b.listing_id where b.status = 'completed'
     ), starts as (
       -- Once billing has started, its first day never moves.
       select u.id as host_id,
              coalesce((select min(f.period_start) from host_fees f where f.host_id = u.id),
                       (select c.day from counted c where c.host_id = u.id and c.nth = $1)) as first_day
         from users u
        where u.status = 'active' and ($2::uuid is null or u.id = $2)
          and exists (select 1 from listings l where l.host_id = u.id and l.status = 'live')
     )
     insert into host_fees (host_id, period_start, period_end, amount_inr)
     select s.host_id, (s.first_day + make_interval(months => n))::date, (s.first_day + make_interval(months => n + 1))::date - 1, $3
       from starts s cross join generate_series(0, 1200) as n
      where s.first_day is not null and (s.first_day + make_interval(months => n))::date <= $4::date
     on conflict (host_id, period_start) do nothing`,
    [startsAfterCompletedBookings, hostId ?? null, monthlyFeeInr, todayInIndia()],
  );
}

export type Fee = {
  id: string;
  period_start: string;
  period_end: string;
  amount_inr: number;
  status: "due" | "paid" | "waived";
  paid_on: string | null;
  note: string | null;
};
const columns = "f.id, f.period_start, f.period_end, f.amount_inr, f.status, f.paid_on, f.note";

export async function getHostPlan(host: User): Promise<{ completed: number; fees: Omit<Fee, "note">[] }> {
  await addFeesDue(host.id);
  const count = await db().query<{ total: number }>(
    "select count(*)::int as total from bookings b join listings l on l.id = b.listing_id where l.host_id = $1 and b.status = 'completed'",
    [host.id],
  );
  const fees = await db().query<Fee>(
    "select id, period_start, period_end, amount_inr, status, paid_on from host_fees where host_id = $1 order by period_start desc",
    [host.id],
  );
  return { completed: count.rows[0]!.total, fees: fees.rows };
}

export type AdminFee = Fee & { host_id: string; host_name: string | null; host_phone: string };

export async function listFees(admin: User, due: boolean): Promise<AdminFee[]> {
  if (!admin.is_admin) throw new NotAllowedError();
  await addFeesDue();
  const { rows } = await db().query<AdminFee>(
    `select ${columns}, f.host_id, u.name as host_name, u.phone as host_phone from host_fees f join users u on u.id = f.host_id
      where (f.status = 'due') = $1 order by ${due ? "f.period_start" : "f.recorded_at desc"} limit 200`,
    [due],
  );
  return rows;
}

export async function recordFee(admin: User, feeId: string, outcome: { status: "paid"; paidOn: string } | { status: "waived"; note: string }): Promise<void> {
  if (!admin.is_admin || !isId(feeId)) throw new NotAllowedError();
  if (outcome.status === "paid" && (!isCalendarDate(outcome.paidOn) || outcome.paidOn > todayInIndia())) {
    throw new UserError("Enter the date it was paid. It can't be in the future.");
  }
  const { rowCount } = await db().query(
    "update host_fees set status = $2, paid_on = $3, note = $4, recorded_by = $5, recorded_at = now() where id = $1 and status = 'due'",
    [
      feeId, outcome.status, outcome.status === "paid" ? outcome.paidOn : null,
      outcome.status === "waived" ? cleanNote(outcome.note, "Say why it's waived") : null, admin.id,
    ],
  );
  if (!rowCount) throw new UserError("This fee is already recorded.");
}
