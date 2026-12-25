import type { BookingStatus } from "@/lib/bookings/status";
import { Icon } from "./icon";

const steps = ["Request sent", "Host accepts", "Advance paid", "Host confirms", "Completed"];

/** The number of steps done. A booking that ended early has none to show. */
const done: Partial<Record<BookingStatus, number>> = { requested: 1, accepted: 2, advance_marked: 3, confirmed: 4, completed: 5 };

/** Shows how far a booking has come and what comes next. */
export function BookingProgress({ status }: { status: BookingStatus }) {
  const count = done[status];
  if (!count) return null;
  return (
    <div className="mt-6">
      <p className="mb-2 font-semibold sm:hidden">
        {count === steps.length ? "All steps done" : `Next: ${steps[count]!.toLowerCase()}`}
      </p>
      <ol aria-label="Booking steps" className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {steps.map((step, index) => (
          <li key={step} aria-current={index === count ? "step" : undefined} className={`border-t-4 pt-2 ${index < count ? "border-accent" : index === count ? "border-ink" : "border-rule"}`}>
            <span className={`sr-only sm:not-sr-only sm:flex sm:items-center sm:gap-1.5 ${index === count ? "font-semibold" : index > count ? "text-muted" : ""}`}>
              {index < count && <Icon name="check" size={16} />}
              {step}
              {index < count && <span className="sr-only">, done</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
