import Link from "next/link";
import { Icon } from "./icon";

export const BackLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="mb-4 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline">
    <Icon name="back" />
    {children}
  </Link>
);

/** The heading and width shared by every page that isn't the home page. */
export function Page({ title, intro, back, narrow, children }: { title: string; back?: { href: string; label: string }; intro?: React.ReactNode; narrow?: boolean; children: React.ReactNode }) {
  return (
    <div className="container-page pt-10 pb-20 md:pt-14 md:pb-28">
      <div className={narrow ? "max-w-xl" : ""}>
        {back && <BackLink href={back.href}>{back.label}</BackLink>}
        <h1 className="max-w-[24ch] text-page">{title}</h1>
        {intro && <div className="mt-3 max-w-[60ch] text-lead text-ink-2">{intro}</div>}
        <div className="mt-8 md:mt-10">{children}</div>
      </div>
    </div>
  );
}
