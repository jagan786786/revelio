import Link from "next/link";
import type { ReactNode } from "react";

import { CarPhoto } from "@/components/shared/car-photo";
import { formatCarPrice } from "@/lib/format";
import { carHref, priceOf, type CarModel } from "../lib/cars";

/** One model: what it costs from, and how many showrooms near the buyer sell it. */
export function CarCard({
  model: { brand, model, cars },
  showrooms,
  photos,
  link = (href) => href,
  action,
}: {
  model: CarModel;
  showrooms: string;
  /** Whether this list has photos; a car without one then has its name in the frame. */
  photos: boolean;
  /** Adds to the link what the page itself was opened with. */
  link?: (href: string) => string;
  /** Under the card, beside its link and not in it. */
  action?: ReactNode;
}) {
  const [cheapest] = cars;
  if (!cheapest) return null;
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-[0_14px_30px_-16px_rgba(16,34,61,0.45)]">
      <Link
        href={link(carHref(cheapest.variant.id))}
        className="group flex flex-1 flex-col focus-visible:outline-offset-[-3px]"
      >
        {photos && (
          <CarPhoto
            photo={cheapest.photo}
            name={`${brand} ${model}`}
            model={model}
            // On a phone an empty frame would push the next car off the screen.
            className={cheapest.photo ? undefined : "max-sm:aspect-[4/1]"}
          />
        )}
        <span className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
          <span>
            <span className="block text-sm text-muted-foreground">{brand}</span>
            <span className="block text-lg font-bold leading-snug group-hover:text-primary">
              {model}
            </span>
          </span>
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-[1.375rem] tabular-nums">
              {formatCarPrice(priceOf(cheapest))}
            </span>
            <span className="text-[13px] text-muted-foreground">
              {cars.length > 1 ? "on-road, from" : "on-road"}
            </span>
          </span>
          <span className="mt-auto text-sm text-muted-foreground">
            {cars.length === 1 ? cheapest.variant.variant : `${String(cars.length)} variants`}
            <br />
            {showrooms}
          </span>
        </span>
      </Link>
      {action}
    </article>
  );
}

export function CarCardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Loading cars…</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden className="h-[19rem] animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
