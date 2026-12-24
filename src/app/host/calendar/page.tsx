import type { Metadata } from "next";
import Link from "next/link";
import { Form, SelectField, SubmitButton, TextField } from "@/components/form";
import { Page } from "@/components/page";
import { BookingTag } from "@/components/status-tag";
import { settings } from "@/config/settings";
import { getCalendar, type CalendarEntry } from "@/lib/bookings/queries";
import { formatDate, formatMinutes, formatSlot, isCalendarDate, weekdayOf, weekdays } from "@/lib/format";
import { addDays, indiaDate } from "@/lib/india-time";
import { getManagedListing, listHostListings } from "@/lib/listings/queries";
import { requireUser } from "@/lib/session";
import { blockTime, unblockTime } from "./actions";

export const metadata: Metadata = { title: "Calendar" };

const times = Array.from({ length: 1440 / settings.booking.startEveryMinutes + 1 }, (_, index) => index * settings.booking.startEveryMinutes);

export default async function CalendarPage({ searchParams }: PageProps<"/host/calendar">) {
  const user = await requireUser("/host/calendar");
  const asked = await searchParams;
  const listings = await listHostListings(user);
  const listing = listings.find((row) => row.id === asked.space) ?? listings.find((row) => row.status === "live") ?? listings[0];
  if (!listing) {
    return (
      <Page title="Calendar">
        <p className="mb-6">List a space first. Its bookings show up here.</p>
        <Link href="/host/new" className="btn btn-primary">List a space</Link>
      </Page>
    );
  }

  const today = indiaDate(new Date());
  const firstDay = typeof asked.from === "string" && isCalendarDate(asked.from) ? asked.from : today;
  const [entries, details] = await Promise.all([getCalendar(user, listing.id, firstDay), getManagedListing(listing.id, user)]);
  const days = Array.from({ length: 7 }, (_, index) => addDays(firstDay, index));
  const link = (from: string, space = listing.id) => `/host/calendar?space=${space}&from=${from}`;
  const dayOf = (entry: CalendarEntry) => (indiaDate(entry.from) < firstDay ? firstDay : indiaDate(entry.from));

  return (
    <Page title="Calendar">
      {listings.length > 1 && (
        <nav aria-label="Space" className="mb-6 flex flex-wrap gap-2">
          {listings.map((row) => (
            <Link key={row.id} href={link(firstDay, row.id)} aria-current={row.id === listing.id ? "page" : undefined} className={`btn btn-small ${row.id === listing.id ? "btn-primary" : ""}`}>
              {row.title}
            </Link>
          ))}
        </nav>
      )}
      <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <section aria-label={`Week from ${formatDate(firstDay)}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-title">{listing.title}</h2>
            <div className="flex gap-2">
              <Link href={link(addDays(firstDay, -7))} className="btn btn-small">Earlier</Link>
              <Link href={link(addDays(firstDay, 7))} className="btn btn-small">Later</Link>
            </div>
          </div>
          <ul className="ruled">
            {days.map((day) => {
              const open = details?.hours.find((hours) => hours.weekday === weekdayOf(day));
              const dayEntries = entries?.filter((entry) => dayOf(entry) === day) ?? [];
              return (
                <li key={day} className="grid gap-x-6 gap-y-3 py-4 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
                  <div>
                    <h3 className="font-semibold">{weekdays[weekdayOf(day)]}{day === today && ", today"}</h3>
                    <p className="text-sm text-muted">{formatDate(day)}</p>
                    <p className="text-sm text-muted">{open ? `Open ${formatMinutes(open.opens_min)} to ${formatMinutes(open.closes_min)}` : "Closed"}</p>
                  </div>
                  {dayEntries.length > 0 ? (
                    <ul className="grid gap-3">
                      {dayEntries.map((entry) => <Entry key={entry.id} entry={entry} listingId={listing.id} />)}
                    </ul>
                  ) : (
                    <p className="text-muted">{open ? "Nothing booked" : ""}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="well self-start p-5 sm:p-6">
          <h2 className="text-title">Block a time</h2>
          <p className="mt-1 mb-5 text-sm text-ink-2">Guests can&apos;t ask for it. Requests already waiting for it are declined.</p>
          <Form key={listing.id} action={blockTime.bind(null, listing.id)} className="grid gap-5">
            <TextField name="date" label="Date" type="date" min={today} defaultValue={firstDay < today ? today : firstDay} required />
            <div className="grid grid-cols-2 gap-4">
              <SelectField name="from" label="From" defaultValue={details?.hours[0]?.opens_min ?? 540}>
                {times.slice(0, -1).map((time) => <option key={time} value={time}>{time === 0 ? "Start of day" : formatMinutes(time)}</option>)}
              </SelectField>
              <SelectField name="to" label="To" defaultValue={1440}>
                {times.slice(1).map((time) => <option key={time} value={time}>{time === 1440 ? "End of day" : formatMinutes(time)}</option>)}
              </SelectField>
            </div>
            <TextField name="note" label="Note (optional)" hint="Only you see this." maxLength={100} />
            <div><SubmitButton busy="Blocking…">Block this time</SubmitButton></div>
          </Form>
        </section>
      </div>
    </Page>
  );
}

function Entry({ entry, listingId }: { entry: CalendarEntry; listingId: string }) {
  const slot = formatSlot(entry.from, entry.ends_at ?? entry.to);
  const hours = slot.split(", ").at(-1);
  if (entry.booking_id && entry.status) {
    return (
      <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link href={`/bookings/${entry.booking_id}`} className="link inline-flex min-h-11 items-center">{hours}</Link>
        <span>{entry.guest_name}</span>
        <BookingTag status={entry.status} />
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span>{hours}, blocked{entry.note && `: ${entry.note}`}</span>
      <Form action={unblockTime.bind(null, listingId, entry.id)}>
        <SubmitButton busy="Unblocking…" className="btn btn-small">Unblock<span className="sr-only"> {slot}</span></SubmitButton>
      </Form>
    </li>
  );
}
