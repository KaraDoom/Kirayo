import { SubNav } from "@/components/sub-nav";
import { countHostWork } from "@/lib/bookings/queries";
import { currentUser } from "@/lib/session";

// Each host page checks who is signed in. This only adds the links between them.
export default async function HostLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const work = user && (await countHostWork(user));
  const links = [
    { href: "/host", label: "Spaces", exact: true },
    { href: "/host/requests", label: work?.waiting ? `Requests (${work.waiting})` : "Requests" },
    { href: "/host/calendar", label: "Calendar" },
    { href: "/host/plan", label: "Plan and fees" },
  ];
  // One return with the same shape, so a page keeps its state when the links first appear.
  return (
    <>
      {!!work?.listings && <SubNav label="Your spaces" links={links} />}
      {children}
    </>
  );
}
