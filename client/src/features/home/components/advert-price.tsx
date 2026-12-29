"use client";

import Link from "next/link";
import { useState } from "react";

import { CarPhoto } from "@/components/shared/car-photo";
import { PricePlate } from "@/components/shared/price-plate";
import { Button } from "@/components/ui/button";
import { carHref, priceOf } from "@/features/cars";
import { formatCarPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HomePageState } from "../hooks/use-home-page";

/** Pick a car: what the advert says, what comes on top, and what they pay here. */
export function AdvertPrice({ state: { hero, models, placeName } }: { state: HomePageState }) {
  const [picked, setPicked] = useState<string | null>(null);
  const shown = models.find(({ key }) => key === picked) ?? hero;
  const [car] = shown?.cars ?? [];
  if (!shown || !car) return null;
  const price = priceOf(car);
  const extra = price - car.exShowroom;
  const { brand, model, variant } = car.variant;
  const electric = car.variant.fuel === "electric";
  return (
    <section
      aria-labelledby="advert"
      className="mt-16 grid items-center gap-x-14 gap-y-8 rounded-2xl bg-background p-5 sm:mt-20 sm:p-10 lg:grid-cols-2 [&>*]:min-w-0"
    >
      <div>
        <h2
          id="advert"
          className="font-display text-balance text-[1.9rem] leading-[1.08] sm:text-[2.6rem]"
        >
          The advert price is not what you pay
        </h2>
        <p className="mt-3 max-w-[44ch] text-muted-foreground sm:text-lg">
          Pick a car and see what is added before it is yours in {placeName}.
        </p>
        <div role="group" aria-label="Car" className="mt-6 flex flex-wrap gap-2">
          {models.map((one) => (
            <button
              key={one.key}
              type="button"
              aria-pressed={one.key === shown.key}
              onClick={() => setPicked(one.key)}
              className={cn(
                "h-12 cursor-pointer rounded-md border-2 bg-card px-4 font-bold hover:border-ink",
                one.key === shown.key && "border-ink bg-ink text-white",
              )}
            >
              {one.model}
            </button>
          ))}
        </div>
      </div>
      <div className="paper overflow-hidden border">
        {car.photo && <CarPhoto photo={car.photo} name={`${brand} ${model}`} model={model} />}
        <div aria-live="polite" className="p-5 sm:p-7">
          <h3 className="text-xl font-bold leading-snug">
            {brand} {model} {variant}
          </h3>
          {/* The whole length is what they pay. */}
          <div aria-hidden className="mt-4 flex h-9 overflow-hidden rounded-sm border-2 border-ink">
            <span
              className="bg-card transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${String((car.exShowroom / price) * 100)}%` }}
            />
            <span className="flex-1 border-l-2 border-ink bg-stone" />
          </div>
          <dl className="mt-3">
            <div className="flex justify-between gap-4 border-b py-2.5">
              <dt className="flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 border-2 border-ink bg-card" />
                The advert says
              </dt>
              <dd className="font-semibold tabular-nums">{formatCarPrice(car.exShowroom)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b py-2.5">
              <dt className="flex items-center gap-2.5">
                <span aria-hidden className="size-3.5 shrink-0 border-2 border-ink bg-stone" />
                Tax, registration, insurance
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums">+ {formatCarPrice(extra)}</dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold">You pay about</p>
            <PricePlate price={formatCarPrice(price)} electric={electric} />
          </div>
          <Button asChild variant="link" className="mt-4 h-11 px-0 text-base font-bold">
            <Link href={carHref(car.variant.id)}>See every line of it</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
