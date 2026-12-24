import { SubNav } from "@/components/sub-nav";
import { currentUser } from "@/lib/session";

// Each admin page and action checks who is signed in. This only adds the links between them.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user?.is_admin) return children;
  return (
    <>
      <SubNav
        label="Admin"
        links={[
          { href: "/admin", label: "Overview", exact: true },
          { href: "/admin/listings", label: "Listings" },
          { href: "/admin/bookings", label: "Bookings" },
          { href: "/admin/fees", label: "Host fees" },
          { href: "/admin/reports", label: "Reports" },
          { href: "/admin/users", label: "People" },
          { href: "/admin/emails", label: "Emails" },
        ]}
      />
      {children}
    </>
  );
}
