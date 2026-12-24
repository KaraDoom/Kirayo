import Link from "next/link";
import { areaLabel } from "@/config/areas";
import type { BookingListRow } from "@/lib/bookings/queries";
import { formatInr, formatSlot } from "@/lib/format";
import { BookingTag } from "./status-tag";

type Props<Row> = { rows: Row[]; detail?: (row: Row) => React.ReactNode; action?: (row: Row) => React.ReactNode };

export function BookingList<Row extends BookingListRow>({ rows, detail, action }: Props<Row>) {
  return (
    <ul className="ruled">
      {rows.map((row) => (
        <li key={row.id} className="grid gap-x-8 gap-y-3 py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-center">
          <div className="min-w-0">
            <h3 className="text-title">{row.listing_title}</h3>
            <p>{formatSlot(row.starts_at, row.ends_at)}</p>
            <p className="text-sm text-muted">{detail ? detail(row) : `${areaLabel(row.area)}, ${formatInr(row.total_inr)}`}</p>
          </div>
          <div>
            <BookingTag status={row.status} />
          </div>
          <div className="flex flex-wrap gap-2">
            {action?.(row)}
            <Link href={`/bookings/${row.id}`} className="btn btn-small">
              Open<span className="sr-only"> booking at {row.listing_title}, {formatSlot(row.starts_at, row.ends_at)}</span>
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
