import { Disclosure } from "@/components/disclosure";
import { Form, SelectField, SubmitButton, TextArea } from "@/components/form";
import { PhotoUpload } from "@/components/photo-upload";
import { ReportPhotos } from "@/components/report-photos";
import { settings } from "@/config/settings";
import type { User } from "@/lib/auth";
import type { BookingView } from "@/lib/bookings/queries";
import { formatTime } from "@/lib/format";
import { reasonLabel, reportReasons } from "@/lib/report-reasons";
import { damageWindow, listOwnReports } from "@/lib/reports";
import { reportDamage, reportProblem } from "../actions";

/** What this person has reported about the booking, and the forms to report more. */
export async function Problems({ booking, user, now }: { booking: BookingView; user: User; now: Date }) {
  const reports = await listOwnReports(user, booking.id);
  const isHost = booking.role === "host";
  const { from, to } = damageWindow(booking);
  const canReportDamage =
    isHost && ["confirmed", "completed", "not_as_listed"].includes(booking.status) && now >= from && now <= to &&
    !reports.some((report) => report.kind === "damage");
  const canReport = !reports.some((report) => report.kind === "booking" && !report.closed_at);

  return (
    <section>
      <h2 className="text-title">If something goes wrong</h2>
      {reports.length > 0 && (
        <ul className="ruled mt-4">
          {reports.map((report) => (
            <li key={report.id} className="py-5">
              <h3 className="font-semibold">You reported: {reasonLabel(report.reason)}</h3>
              <p className="text-sm text-muted">{formatTime(report.created_at)}</p>
              <p className="mt-2 max-w-[60ch] whitespace-pre-line">{report.details}</p>
              <ReportPhotos ids={report.photos} />
              {report.answer ? (
                <p className="mt-3 max-w-[60ch]"><strong>Kirayo answered:</strong> {report.answer}</p>
              ) : (
                <>
                  <p className="mt-3">Kirayo is looking into it.{report.kind === "damage" && report.photos.length === 0 && " Add photos of the damage."}</p>
                  <PhotoUpload url={`/api/reports/${report.id}/photos`} max={settings.reports.maxPhotos} count={report.photos.length} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-4">
        {canReport && (
          <Disclosure label="Report a problem">
            <Form action={reportProblem.bind(null, booking.id)} className="grid max-w-md gap-5">
              <SelectField name="reason" label="What's wrong?">
                {Object.entries(isHost ? reportReasons.host : reportReasons.guest).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </SelectField>
              <TextArea name="details" label="What happened?" hint="Only Kirayo reads this. You can add photos after sending." maxLength={2000} />
              <div><SubmitButton busy="Sending…">Send to Kirayo</SubmitButton></div>
            </Form>
          </Disclosure>
        )}
        {canReportDamage && (
          <Disclosure label="Report damage">
            <p className="mb-5 max-w-[60ch]">
              You can do this until {formatTime(to)}. Kirayo can warn, pause or remove a guest, but doesn&apos;t pay for damage.
            </p>
            <Form action={reportDamage.bind(null, booking.id)} className="grid max-w-md gap-5">
              <TextArea name="details" label="What was damaged?" hint="You can add photos after sending." maxLength={2000} />
              <div><SubmitButton busy="Sending…">Send to Kirayo</SubmitButton></div>
            </Form>
          </Disclosure>
        )}
      </div>
    </section>
  );
}
