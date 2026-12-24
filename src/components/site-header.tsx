import Link from "next/link";
import { currentUser } from "@/lib/session";
import { NavLinks } from "./nav-links";

export async function SiteHeader() {
  const user = await currentUser();
  const links = [
    { href: "/search", label: "Find a space" },
    { href: "/how-it-works", label: "How it works" },
    ...(user ? [{ href: "/bookings", label: "My bookings" }] : []),
    { href: "/host", label: user ? "Your spaces" : "List your space" },
    ...(user?.is_admin ? [{ href: "/admin/listings", label: "Admin" }] : []),
    user ? { href: "/account", label: "Account" } : { href: "/sign-in", label: "Sign in" },
  ];
  return (
    <header className="border-b border-ink">
      <div className="container-page relative flex min-h-16 items-center justify-between gap-4">
        <Link href="/" className="inline-flex min-h-11 items-center text-title font-bold tracking-tight">
          Kirayo
        </Link>
        <NavLinks links={links} />
      </div>
    </header>
  );
}
