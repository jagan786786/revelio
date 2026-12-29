import Link from "next/link";

import { CarPhoto } from "@/components/shared/car-photo";
import { PricePlate } from "@/components/shared/price-plate";
import { Button } from "@/components/ui/button";
import { carHref, priceOf } from "@/features/cars";
import { formatCarPrice } from "@/lib/format";
import type { HomePageState } from "../hooks/use-home-page";

/** One real car here: what the advert says, what comes on top, and what they pay. */
export function AdvertPrice({ state: { hero, placeName } }: { state: HomePageState }) {
  const [car] = hero?.cars ?? [];
  if (!hero || !car) return null;
  const price = priceOf(car);
  const { brand, model, variant } = car.variant;
  return (
    <section
      aria-labelledby="advert"
      className="grid items-center gap-8 pt-14 sm:pt-20 lg:grid-cols-2 lg:gap-14 [&>*]:min-w-0"
    >
      <div className="flex flex-col items-start gap-4">
        <h2
          id="advert"
          className="font-display text-balance text-[1.6rem] leading-[1.12] sm:text-[2.1rem]"
        >
          The advert price is not what you pay.
        </h2>
        <p className="max-w-[44ch] text-muted-foreground">
          In {placeName}, the {brand} {model} costs {formatCarPrice(price - car.exShowroom)} more
          than the advert says. We add it up for every car, so you never find out at the desk.
        </p>
        <Button
          asChild
          variant="outline"
          className="h-12 border-2 border-primary px-6 text-base font-bold text-primary"
        >
          <Link href={carHref(car.variant.id)}>See where the money goes</Link>
        </Button>
      </div>
      <div className="paper mx-auto w-full max-w-[34rem] overflow-hidden border">
        {car.photo && <CarPhoto photo={car.photo} name={`${brand} ${model}`} model={model} />}
        <div className="p-5 sm:p-7">
          <h3 className="text-xl font-bold leading-snug">
            {brand} {model} {variant}
          </h3>
          <dl className="mt-3">
            <div className="flex justify-between gap-4 border-b py-2.5">
              <dt>The advert says</dt>
              <dd className="font-semibold tabular-nums">{formatCarPrice(car.exShowroom)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b py-2.5">
              <dt>Tax, registration, insurance</dt>
              <dd className="shrink-0 font-semibold tabular-nums">
                + {formatCarPrice(price - car.exShowroom)}
              </dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold">You pay about</p>
            <PricePlate price={formatCarPrice(price)} />
          </div>
        </div>
      </div>
    </section>
  );
}
