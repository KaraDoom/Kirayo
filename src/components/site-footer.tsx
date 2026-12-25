import Link from "next/link";
import { listingTypes } from "@/lib/listings/schema";

const columns = [
  {
    title: "Find a space",
    links: [
      { href: "/search?type=podcast", label: `${listingTypes.podcast}s` },
      { href: "/search?type=kitchen", label: `${listingTypes.kitchen}s` },
    ],
  },
  { title: "Hosts", links: [{ href: "/host", label: "List your space" }] },
  {
    title: "Kirayo",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/terms", label: "Terms and refund rules" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-ink">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[2fr_1fr_1fr_1fr] md:py-16">
        <p className="max-w-[34ch] text-lead">
          Podcast rooms and kitchen studios by the hour, in Gurugram and South Delhi.
        </p>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-base tracking-normal">{column.title}</h2>
            <ul className="mt-1">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
