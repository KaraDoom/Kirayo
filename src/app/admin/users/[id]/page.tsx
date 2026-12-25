import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingList } from "@/components/booking-list";
import { ChoiceField, Form, SubmitButton, TextArea } from "@/components/form";
import { Page } from "@/components/page";
import { StatusTag, UserTag } from "@/components/status-tag";
import { listUserBookings } from "@/lib/bookings/admin";
import { formatPhone, formatTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { getUserDetail, type UserAction } from "@/lib/users";
import { actOnUser } from "../../actions";

export const metadata: Metadata = { title: "Person" };

const actionNames: Record<UserAction, string> = { warn: "Warned", pause: "Paused", remove: "Removed", restore: "Restored" };

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  const admin = await requireAdmin(`/admin/users/${id}`);
  const user = await getUserDetail(admin, id);
  if (!user) notFound();
  const bookings = await listUserBookings(admin, id);
  const choices: Partial<Record<UserAction, string>> =
    user.status === "active" ? { warn: "Warn", pause: "Pause", remove: "Remove" }
    : user.status === "paused" ? { restore: "Restore", remove: "Remove" }
    : { restore: "Restore" };

  return (
    <Page back={{ href: "/admin/users", label: "People" }} title={user.name ?? "No name yet"} intro={<p>{formatPhone(user.phone)}{user.email && `, ${user.email}`}</p>}>
      {user.is_admin ? <span className="tag tag-on">Admin</span> : <UserTag status={user.status} />}
      <div className="mt-10 grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="grid min-w-0 content-start gap-14">
          {user.spaces.length > 0 && (
            <section>
              <h2 className="mb-4 text-title">Spaces</h2>
              <ul className="ruled">
                {user.spaces.map((space) => (
                  <li key={space.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <Link href={`/admin/listings/${space.id}`} className="link inline-flex min-h-11 items-center">{space.title}</Link>
                    <StatusTag status={space.status} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2 className="mb-4 text-title">Bookings</h2>
            {bookings.length > 0 ? <BookingList rows={bookings} /> : <p className="border-t border-ink py-4">None yet.</p>}
          </section>
          {user.actions.length > 0 && (
            <section>
              <h2 className="mb-4 text-title">What admins did</h2>
              <ul className="ruled">
                {user.actions.map((action) => (
                  <li key={action.at.getTime()} className="py-3">
                    <p className="font-semibold">{actionNames[action.action]}</p>
                    <p className="max-w-[60ch]">{action.note}</p>
                    <p className="text-sm text-muted">{action.admin_name}, {formatTime(action.at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {!user.is_admin && (
          <section className="well self-start p-5 sm:p-6">
            <h2 className="text-title">Take action</h2>
            <p className="mt-2 mb-5 text-sm text-ink-2">
              Pausing or removing signs them out, hides their spaces and closes their waiting requests. Accepted bookings stay open, so
              settle those with both sides first.
            </p>
            <Form action={actOnUser.bind(null, id)} confirm="Save this for this person?" className="grid gap-5">
              <ChoiceField name="action" label="What to do" options={choices as Record<string, string>} />
              <TextArea name="note" label="Why" hint="They see the text of a warning." rows={3} maxLength={500} />
              <div><SubmitButton busy="Saving…">Save</SubmitButton></div>
            </Form>
          </section>
        )}
      </div>
    </Page>
  );
}
