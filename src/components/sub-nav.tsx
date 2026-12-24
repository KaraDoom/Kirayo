"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = { label: string; links: { href: string; label: string; exact?: boolean }[] };

/** Links between the screens of one section. Scrolls sideways when they don't fit. */
export function SubNav({ label, links }: Props) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="border-b border-rule">
      <ul className="container-page flex gap-6 overflow-x-auto overscroll-x-contain">
        {links.map((link) => {
          const current = pathname === link.href || (!link.exact && pathname.startsWith(`${link.href}/`));
          return (
            <li key={link.href} className="shrink-0">
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-12 items-center border-b-2 focus-visible:-outline-offset-2 ${current ? "border-ink font-semibold" : "border-transparent text-ink-2"}`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
