"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = { label: string; links: { href: string; label: string; exact?: boolean }[] };

/** Links between the screens of one section. */
export function SubNav({ label, links }: Props) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="border-b border-rule">
      <ul className="container-page flex flex-wrap gap-x-6">
        {links.map((link) => {
          const current = pathname === link.href || (!link.exact && pathname.startsWith(`${link.href}/`));
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-11 items-center border-b-2 ${current ? "border-ink font-semibold" : "border-transparent text-ink-2"}`}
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
