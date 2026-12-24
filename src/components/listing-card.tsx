import Link from "next/link";
import { areaLabel } from "@/config/areas";
import { formatInr } from "@/lib/format";
import type { ListingCard as Card } from "@/lib/listings/queries";
import { listingTypes } from "@/lib/listings/schema";
import { Photo } from "./photo";
import { DemoTag } from "./status-tag";

export function ListingCard({ card, eager }: { card: Card; eager?: boolean }) {
  return (
    <article className="group relative">
      {card.photo_id && (
        <Photo id={card.photo_id} alt="" sizes="(min-width: 64rem) 30vw, (min-width: 40rem) 50vw, 100vw" className="aspect-4/3 w-full" eager={eager} />
      )}
      <div className="mt-4 flex items-start justify-between gap-4">
        <h3 className="text-title">
          <Link href={`/spaces/${card.id}`} className="decoration-accent decoration-2 underline-offset-4 group-hover:underline after:absolute after:inset-0">
            {card.title}
          </Link>
        </h3>
        {card.is_demo && <DemoTag />}
      </div>
      <p className="mt-1 text-muted">
        {listingTypes[card.type]}, {areaLabel(card.area)}
      </p>
      <p className="mt-2">
        <strong className="tabular-nums">{formatInr(card.hourly_price_inr)}</strong> an hour, {card.minimum_hours}{" "}
        {card.minimum_hours === 1 ? "hour" : "hours"} minimum, up to {card.max_people} people
      </p>
      {card.visited_on && <span className="tag tag-in mt-3">Visited by Kirayo</span>}
    </article>
  );
}

export function ListingGrid({ cards }: { cards: Card[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card, index) => (
        <li key={card.id} className="min-w-0">
          <ListingCard card={card} eager={index < 2} />
        </li>
      ))}
    </ul>
  );
}
