import Link from "next/link";

type Props = { label: string; tabs: { href: string; label: string; current: boolean }[] };

/** Switches between the lists on one admin screen. */
export const Tabs = ({ label, tabs }: Props) => (
  <nav aria-label={label} className="mb-8 flex flex-wrap gap-2">
    {tabs.map((tab) => (
      <Link key={tab.href} href={tab.href} aria-current={tab.current ? "page" : undefined} className={`btn btn-small ${tab.current ? "btn-primary" : ""}`}>
        {tab.label}
      </Link>
    ))}
  </nav>
);
