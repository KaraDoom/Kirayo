"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

type Props = { links: { href: string; label: string }[] };

export function NavLinks({ links }: Props) {
  const pathname = usePathname();
  // A new key on each page closes the menu after someone follows a link.
  return <Menu key={pathname} links={links} pathname={pathname} />;
}

function Menu({ links, pathname }: Props & { pathname: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <nav
      aria-label="Main"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="btn btn-small md:hidden"
        aria-expanded={open}
        aria-controls="main-menu"
        onClick={() => setOpen(!open)}
      >
        {open ? "Close" : "Menu"}
      </button>
      <ul
        id="main-menu"
        className={`${open ? "block" : "hidden"} absolute inset-x-0 top-full z-40 border-b border-ink bg-paper px-(--gutter) py-2 md:static md:flex md:gap-7 md:border-0 md:p-0`}
      >
        {links.map((link) => {
          const current = pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-12 items-center font-semibold underline-offset-8 hover:underline md:min-h-11 ${current ? "underline decoration-accent decoration-2" : ""}`}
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
