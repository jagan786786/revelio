import Link from "next/link";
import type { ReactNode } from "react";

import { CarPhoto } from "@/components/shared/car-photo";
import { NamePlate } from "@/components/shared/name-plate";
import { PricePlate } from "@/components/shared/price-plate";
import { formatCarPrice } from "@/lib/format";
import { carHref, factsOf, priceOf, type CarModel } from "../lib/cars";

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
  const electric = cheapest.variant.fuel === "electric";
  const facts = factsOf(cars);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card transition-[box-shadow,transform] duration-200 ease-out hover:shadow-[0_14px_30px_-16px_rgba(16,34,61,0.45)] motion-safe:hover:-translate-y-0.5">
      <Link
        href={link(carHref(cheapest.variant.id))}
        className="group flex flex-1 flex-col focus-visible:outline-offset-[-3px]"
      >
        {cheapest.photo ? (
          <CarPhoto photo={cheapest.photo} name={`${brand} ${model}`} model={model} />
        ) : (
          <NamePlate
            {...{ brand, model, electric }}
            // As tall as the photos beside it; on a phone nothing is beside it.
            className={photos ? "sm:aspect-[16/10]" : "min-h-32"}
          />
        )}
        <span className="flex flex-1 flex-col items-start gap-3 p-4 sm:p-5">
          {cheapest.photo && (
            <span>
              <span className="block text-sm text-muted-foreground">{brand}</span>
              <span className="block text-lg font-bold leading-snug transition-colors group-hover:text-primary">
                {model}
              </span>
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <PricePlate small price={formatCarPrice(priceOf(cheapest))} electric={electric} />
            <span className="text-sm text-muted-foreground">
              {cars.length > 1 ? "on-road, from" : "on-road"}
            </span>
          </span>
          <span className="mt-auto text-sm text-muted-foreground">
            <span className="block font-semibold text-foreground">
              {facts}
              {cars.length > 1 && `, ${String(cars.length)} variants`}
            </span>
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
