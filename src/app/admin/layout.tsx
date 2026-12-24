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
          { href: "/admin/listings", label: "Listings" },
          { href: "/admin/bookings", label: "Bookings" },
        ]}
      />
      {children}
    </>
  );
}
