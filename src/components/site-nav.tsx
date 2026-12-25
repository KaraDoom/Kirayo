import { cookies } from "next/headers";
import { countHostWork } from "@/lib/bookings/queries";
import { currentUser } from "@/lib/session";
import { Sidebar, type NavItem } from "./sidebar";

/** The site's one menu. The links inside a section show only while someone is in it. */
export async function SiteNav() {
  const user = await currentUser();
  const work = user && (await countHostWork(user));
  const todo = work ? work.waiting + work.advances + work.refunds : 0;
  const items: NavItem[] = [{ href: "/search", label: "Find a space", icon: "search" }];
  if (user) items.push({ href: "/bookings", label: "My bookings", icon: "calendar" });
  items.push(
    work?.listings
      ? {
          href: "/host",
          label: "Your spaces",
          icon: "home",
          inside: [
            { href: "/host/requests", label: todo ? `Requests (${todo})` : "Requests" },
            { href: "/host/calendar", label: "Calendar" },
            { href: "/host/plan", label: "Plan and fees" },
          ],
        }
      : { href: "/host", label: "List your space", icon: "home" },
  );
  if (user?.is_admin) {
    items.push({
      href: "/admin",
      label: "Admin",
      icon: "shield",
      inside: [
        { href: "/admin/listings", label: "Listings" },
        { href: "/admin/bookings", label: "Bookings" },
        { href: "/admin/fees", label: "Host fees" },
        { href: "/admin/reports", label: "Reports" },
        { href: "/admin/users", label: "People" },
        { href: "/admin/emails", label: "Emails" },
      ],
    });
  }
  const footer: NavItem[] = [
    { href: "/how-it-works", label: "How it works", icon: "help" },
    user ? { href: "/account", label: "Account", icon: "person" } : { href: "/sign-in", label: "Sign in", icon: "person" },
  ];
  return <Sidebar items={items} footer={footer} startsClosed={(await cookies()).get("sidebar")?.value === "closed"} />;
}
