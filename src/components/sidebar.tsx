"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Icon, type IconName } from "./icon";

type SubItem = { href: string; label: string };
export type NavItem = SubItem & { icon: IconName; inside?: SubItem[] };
type Props = { items: NavItem[]; footer: NavItem[] };

const isIn = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

function Item({ item, small, onFollow }: { item: NavItem; small?: boolean; onFollow?: () => void }) {
  const pathname = usePathname();
  const inSection = isIn(pathname, item.href);
  const insideNow = item.inside?.find((link) => isIn(pathname, link.href));
  return (
    <li>
      <Link
        href={item.href}
        onClick={onFollow}
        title={small ? item.label : undefined}
        aria-current={inSection && (small || !insideNow) ? "page" : undefined}
        className={`nav-item ${small ? "justify-center px-0" : ""} ${inSection ? "font-semibold" : ""}`}
      >
        <Icon name={item.icon} />
        <span className={small ? "sr-only" : ""}>{item.label}</span>
      </Link>
      {!small && inSection && item.inside && (
        <ul className="mt-1 mb-2">
          {item.inside.map((link) => (
            <li key={link.href}>
              <Link href={link.href} onClick={onFollow} aria-current={link === insideNow ? "page" : undefined} className={`nav-item pl-11 ${link === insideNow ? "font-semibold" : "text-ink-2"}`}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const Items = ({ items, footer, small, onFollow }: Props & { small?: boolean; onFollow?: () => void }) => (
  <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col justify-between gap-6 overflow-y-auto p-2">
    <ul className="grid gap-1">
      {items.map((item) => <Item key={item.href} item={item} small={small} onFollow={onFollow} />)}
    </ul>
    <ul className="grid gap-1">
      {footer.map((item) => <Item key={item.href} item={item} small={small} onFollow={onFollow} />)}
    </ul>
  </nav>
);

const Wordmark = ({ onFollow }: { onFollow?: () => void }) => (
  <Link href="/" onClick={onFollow} className="inline-flex min-h-11 items-center px-3 text-title font-bold tracking-tight">
    Kirayo
  </Link>
);

/** A menu down the left side that folds to icons. On smaller screens it slides in from a button. */
export function Sidebar({ items, footer, startsClosed }: Props & { startsClosed: boolean }) {
  const [closed, setClosed] = useState(startsClosed);
  const drawer = useRef<HTMLDialogElement>(null);
  const closeDrawer = () => drawer.current?.close();

  function toggle() {
    setClosed(!closed);
    // The server reads this, so the next page starts the same way.
    document.cookie = `sidebar=${closed ? "open" : "closed"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <header className="flex min-h-16 items-center gap-1 border-b border-rule px-2 sm:px-3 xl:hidden">
        <button type="button" className="icon-btn" aria-label="Open menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
          <Icon name="menu" />
        </button>
        <Wordmark />
      </header>
      <dialog
        ref={drawer}
        aria-label="Menu"
        className="drawer"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex min-h-16 items-center justify-between px-2">
            <Wordmark onFollow={closeDrawer} />
            <button type="button" className="icon-btn" aria-label="Close menu" onClick={closeDrawer}>
              <Icon name="close" />
            </button>
          </div>
          <Items items={items} footer={footer} onFollow={closeDrawer} />
        </div>
      </dialog>
      <header className={`sticky top-0 hidden h-svh shrink-0 flex-col border-r border-rule bg-paper-2 xl:flex ${closed ? "w-16" : "w-60"}`}>
        <div className={`flex min-h-16 items-center px-2 ${closed ? "justify-center" : "justify-between"}`}>
          {!closed && <Wordmark />}
          <button type="button" className="icon-btn" aria-label={closed ? "Open sidebar" : "Close sidebar"} aria-expanded={!closed} onClick={toggle}>
            <Icon name="panel" />
          </button>
        </div>
        <Items items={items} footer={footer} small={closed} />
      </header>
    </>
  );
}
