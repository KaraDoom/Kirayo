import type { Metadata } from "next";
import { Page } from "@/components/page";
import { settings } from "@/config/settings";
import { getHostPlan } from "@/lib/fees";
import { countOf, formatDate, formatInr } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Plan and fees" };

const { monthlyFeeInr, startsAfterCompletedBookings } = settings.hostPlan;
const statusText = { due: "Due", paid: "Paid", waived: "Not charged" };

export default async function HostPlanPage() {
  const { completed, fees } = await getHostPlan(await requireUser("/host/plan"));
  return (
    <Page
      title={`${formatInr(monthlyFeeInr)} a month, no commission`}
      intro={<p>The fee starts after {startsAfterCompletedBookings} completed bookings. Guests always pay you directly.</p>}
    >
      <p className="max-w-[60ch]">
        You have {countOf(completed, "completed booking", "completed bookings")}.{" "}
        {fees.length === 0 && completed < startsAfterCompletedBookings && "You don't owe anything yet."}
        {fees.some((fee) => fee.status === "due") && "Kirayo will contact you to collect what is due."}
      </p>
      {fees.length > 0 && (
        <table className="mt-10 w-full max-w-3xl border-t border-ink text-left">
          <thead className="text-sm text-muted">
            <tr>
              <th scope="col" className="py-3 pr-4 font-normal">Month</th>
              <th scope="col" className="py-3 pr-4 font-normal">Fee</th>
              <th scope="col" className="py-3 font-normal">Status</th>
            </tr>
          </thead>
          <tbody>
            {fees.map((fee) => (
              <tr key={fee.id} className="border-t border-rule align-top">
                <td className="py-3 pr-4">{formatDate(fee.period_start)} to {formatDate(fee.period_end)}</td>
                <td className="py-3 pr-4 font-semibold tabular-nums">{formatInr(fee.amount_inr)}</td>
                <td className="py-3">{statusText[fee.status]}{fee.paid_on && ` on ${formatDate(fee.paid_on)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Page>
  );
}
