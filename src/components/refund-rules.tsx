import { settings } from "@/config/settings";

const { fullRefundHoursBefore, partRefundHoursBefore, partRefundPercent, noShowMinutes, refundWithinHours } = settings.cancellation;

/** The same cancellation rules apply to every space. */
export function RefundRules() {
  const rows = [
    [`You cancel ${fullRefundHoursBefore} hours or more before`, "All of your advance back"],
    [`You cancel ${partRefundHoursBefore} to ${fullRefundHoursBefore} hours before`, `${partRefundPercent}% of your advance back`],
    [`You cancel less than ${partRefundHoursBefore} hours before`, "The host keeps the advance"],
    [`You are ${noShowMinutes} minutes late without contact`, "The host keeps the advance"],
    ["The host cancels, or the space isn't as listed", `All of your advance back within ${refundWithinHours} hours`],
  ] as const;
  return (
    <dl className="ruled">
      {rows.map(([when, what]) => (
        <div key={when} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-2">
          <dt>{when}</dt>
          <dd className="font-semibold">{what}</dd>
        </div>
      ))}
    </dl>
  );
}

export const NoGuarantee = () => (
  <>Hosts send refunds straight to you. Kirayo doesn&apos;t hold the money, so it can&apos;t force a refund.</>
);
