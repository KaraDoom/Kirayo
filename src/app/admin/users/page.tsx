import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { UserTag } from "@/components/status-tag";
import { countOf, formatPhone } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { listUsers } from "@/lib/users";

export const metadata: Metadata = { title: "People" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireAdmin("/admin/users");
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  const users = await listUsers(admin, search);
  return (
    <Page title="People">
      <form role="search" className="mb-8 flex max-w-xl flex-wrap items-end gap-3">
        <div className="min-w-0 grow">
          <label htmlFor="q" className="mb-1.5 block font-semibold">Name, phone or email</label>
          <input id="q" name="q" type="search" defaultValue={search} className="input" />
        </div>
        <button type="submit" className="btn btn-primary">Search</button>
      </form>
      {users.length === 0 ? (
        <p className="border-t border-ink py-8">Nobody matches that.</p>
      ) : (
        <ul className="ruled">
          {users.map((user) => (
            <li key={user.id} className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_auto_auto] md:items-center">
              <div className="min-w-0">
                <h2 className="font-semibold">{user.name ?? "No name yet"}</h2>
                <p className="text-sm text-muted">{formatPhone(user.phone)}</p>
              </div>
              <p>
                {countOf(user.listings, "space", "spaces")}, {countOf(user.bookings, "booking", "bookings")}
                {user.warnings > 0 && `, ${countOf(user.warnings, "warning", "warnings")}`}
              </p>
              <div>{user.is_admin ? <span className="tag tag-on">Admin</span> : <UserTag status={user.status} />}</div>
              <Link href={`/admin/users/${user.id}`} className="btn btn-small justify-self-start">
                Open<span className="sr-only"> {user.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {users.length === 100 && <p className="mt-6 text-sm text-muted">Only the newest 100 are shown. Search to find others.</p>}
    </Page>
  );
}
