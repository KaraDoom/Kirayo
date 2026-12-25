import { settings } from "@/config/settings";
import { countOf, formatInr } from "@/lib/format";
import type { PricedCharge } from "@/lib/bookings/rules";

type Props = {
  hours: number;
  hourly_price_inr: number;
  charges: PricedCharge[];
  total_inr: number;
  advance_inr: number;
  security_deposit_inr: number;
  overtime_price_inr: number;
};

/** The full price of one booking, line by line. */
export function BookingPrice(price: Props) {
  const lines: [string, number][] = [
    [`${countOf(price.hours, "hour", "hours")} at ${formatInr(price.hourly_price_inr)}`, price.hours * price.hourly_price_inr],
    ...price.charges.map((charge): [string, number] => [charge.label, charge.total_inr]),
  ];
  return (
    <>
      <dl className="ruled">
        {lines.map(([label, amount], index) => (
          <Line key={index} label={label} amount={amount} />
        ))}
        <Line label="Total" amount={price.total_inr} strong />
        <Line label={`Advance, ${settings.booking.advancePercent}% after the host accepts`} amount={price.advance_inr} />
        <Line label="Balance, when you arrive" amount={price.total_inr - price.advance_inr} />
      </dl>
      <p className="mt-3 text-sm text-ink-2">
        {price.security_deposit_inr > 0 &&
          `The host also holds a ${formatInr(price.security_deposit_inr)} security deposit and returns it after the booking. `}
        {price.overtime_price_inr > 0
          ? `Staying longer costs ${formatInr(price.overtime_price_inr)} an hour.`
          : "Overtime has no extra charge."}
      </p>
    </>
  );
}

function Line({ label, amount, strong }: { label: string; amount: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-6 py-3 ${strong ? "text-lead font-bold" : ""}`}>
      <dt className="min-w-0">{label}</dt>
      <dd className="shrink-0 text-right font-semibold tabular-nums">{formatInr(amount)}</dd>
    </div>
  );
}
