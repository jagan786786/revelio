import { ArrowLeft, CarFront, RefreshCw } from "lucide-react";
import Link from "next/link";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageGuide } from "@/components/shared/page-guide";
import { PricePlate } from "@/components/shared/price-plate";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatCarPrice, formatFair, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CarOnSale } from "@/services/fairquote";
import type { CarPageState } from "../hooks/use-car-page";
import { carHref, compareHref, priceOf } from "../lib/cars";
import { BeforeYouDecide } from "./before-you-decide";
import { CarGallery } from "./car-gallery";
import { CarFacts } from "./car-facts";
import { WhoSellsIt } from "./who-sells-it";

/** One car: what it costs on the road here, who sells it, and what the price is made of. */
export function CarView({ state }: { state: CarPageState }) {
  const { car } = state;
  if (state.error) {
    return (
      <div role="alert">
        <EmptyState
          icon={RefreshCw}
          title="This car didn’t load"
          description={state.error.message}
          action={<Button onClick={state.retry}>Try again</Button>}
        />
      </div>
    );
  }
  if (car === undefined) return <CardSkeleton label="Loading the car…" />;
  if (car === null) {
    return (
      <EmptyState
        icon={CarFront}
        title="We have no price for this car here"
        description="It may be new, no longer sold, or not checked yet for your state."
        action={
          <Button asChild>
            <Link href={state.link(routes.cars)}>See all cars</Link>
          </Button>
        }
      />
    );
  }

  const { variant } = car;
  const pictured = state.photos.length > 0;
  return (
    <>
      <section className="band -mt-6 pb-10 pt-4 sm:-mt-10 sm:pb-12 sm:pt-6">
        <Link
          href={state.link(routes.cars)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> All cars
        </Link>
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12 [&>*]:min-w-0">
          {pictured && (
            <CarGallery photos={state.photos} name={`${variant.brand} ${variant.model}`} />
          )}
          <div className="space-y-5">
            <h1 className="font-display text-[2rem] leading-[1.08] sm:text-[2.6rem]">
              {variant.brand} {variant.model}
            </h1>
            <Variants state={state} currentId={variant.id} />
            {pictured && <PriceHere state={state} car={car} />}
          </div>
          {!pictured && (
            <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
              <PriceHere state={state} car={car} />
            </div>
          )}
        </div>
      </section>

      <PageGuide className="mt-6" />
      <WhoSellsIt state={state} />

      <div className="mt-14 grid gap-12 lg:grid-cols-2 [&>*]:min-w-0">
        <section aria-labelledby="money">
          <h2 id="money" className="font-display text-2xl">
            Where the money goes
          </h2>
          <dl className="mt-3">
            {state.lines.map((line) => (
              <div key={line.id} className="flex justify-between gap-4 border-b py-3">
                <dt>{line.label}</dt>
                <dd className="shrink-0 text-right font-semibold tabular-nums">
                  {formatFair(line)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">
            Handling, accessories and extended warranty are not in this price. You can refuse them.
          </p>
          <CarFacts car={car} />
        </section>
        <BeforeYouDecide purchase={state.purchase} link={state.link} />
      </div>
    </>
  );
}

/** The figure, what it can vary by, and the two ways on. */
function PriceHere({ state, car }: { state: CarPageState; car: CarOnSale }) {
  return (
    <div className="space-y-5">
      <PricePlate price={formatCarPrice(priceOf(car))} />
      <p className="max-w-prose">
        A fair on-road price in {state.placeName} is{" "}
        <strong className="font-semibold">
          {formatRupees(car.fairLow)} to {formatRupees(car.fairHigh)}
        </strong>
        , depending on the insurance you choose.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild className="h-12 px-6 text-base font-bold">
          <a href="#showrooms">See who sells it</a>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-12 border-2 border-ink px-6 text-base font-bold"
        >
          <Link href={state.link(compareHref([car.variant.id]))}>Compare with others</Link>
        </Button>
      </div>
    </div>
  );
}

function Variants({ state, currentId }: { state: CarPageState; currentId: string }) {
  return (
    <nav aria-label="Variants">
      <ul className="flex flex-wrap gap-2">
        {state.variants.map(({ variant }) => {
          const current = variant.id === currentId;
          return (
            <li key={variant.id}>
              <Link
                href={state.link(carHref(variant.id))}
                scroll={false}
                // All of it beforehand, so that changing the variant changes the page at once.
                prefetch
                replace
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-lg border-2 bg-card px-4 text-[15px] font-semibold hover:border-ink",
                  current && "border-primary text-primary hover:border-primary",
                )}
              >
                {variant.variant}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
