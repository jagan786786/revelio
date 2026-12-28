"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { CarPhoto } from "@/components/shared/car-photo";
import { PricePlate } from "@/components/shared/price-plate";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { priceOf } from "@/features/cars";
import { PlaceChooser } from "@/features/place";
import { formatCarPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { HomePageState } from "../hooks/use-home-page";
import { BUDGETS } from "../lib/budgets";

/** What the site is for, a search, and beside it a real price (or, on a first visit, the place). */
export function Hero({ state }: { state: HomePageState }) {
  return (
    <section className="bg-background">
      <div className="container-page grid items-center gap-10 py-9 sm:py-14 lg:grid-cols-2 lg:gap-12 [&>*]:min-w-0">
        <div className="space-y-5 sm:space-y-6">
          <h1 className="font-display text-balance text-[2.1rem] leading-[1.06] sm:text-[3.2rem]">
            Know what the car really costs before you walk in.
          </h1>
          <p className="max-w-[46ch] text-pretty text-[17px] text-muted-foreground sm:text-lg">
            Every brand, with road tax, registration and insurance already added for your area. Then
            see which showroom near you sells it for less.
          </p>
          <SearchBox />
          <div
            role="group"
            aria-label="On-road budget"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="w-full text-sm text-muted-foreground">On-road budget</span>
            {BUDGETS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={state.budget === id}
                onClick={() => state.setBudget(id)}
                className={cn(
                  "h-11 cursor-pointer rounded-full border bg-card px-4 text-sm font-semibold hover:border-ink",
                  state.budget === id && "border-ink bg-ink text-white",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {state.status === "no-place" ? (
          <div>
            <h2 className="mb-3 text-lg font-bold">Where are you buying your car?</h2>
            <PlaceChooser onChoose={state.choose} />
          </div>
        ) : (
          <RealPrice state={state} />
        )}
      </div>
    </section>
  );
}

function SearchBox() {
  const id = useId();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const query = typed.trim();
        router.push(query === "" ? routes.cars : `${routes.cars}?q=${encodeURIComponent(query)}`);
      }}
      className="flex flex-wrap gap-2.5 rounded-xl bg-card p-2.5 shadow-[0_10px_30px_rgba(16,34,61,0.12)]"
    >
      <div className="min-w-0 flex-[1_1_13rem] px-2 pt-1 sm:px-3">
        <label htmlFor={id} className="block text-xs font-semibold text-muted-foreground">
          Car or brand
        </label>
        <input
          id={id}
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Creta, Nexon, Swift"
          className="w-full min-w-0 bg-transparent py-1 text-[17px] font-medium outline-offset-4 placeholder:text-muted-foreground/80"
        />
      </div>
      <Button
        type="submit"
        className="h-[3.25rem] flex-[1_0_auto] px-7 text-base font-bold sm:flex-none"
      >
        Show prices
      </Button>
    </form>
  );
}

/** A real car at the visitor's place: what the advert says, what comes on top, and what they pay. */
function RealPrice({ state: { hero, placeName, status } }: { state: HomePageState }) {
  const [car] = hero?.cars ?? [];
  if (!hero || !car) {
    return (
      <div
        aria-hidden
        className={cn("paper hidden h-72 border lg:block", status === "loading" && "animate-pulse")}
      />
    );
  }
  const price = priceOf(car);
  const { brand, model, variant } = car.variant;
  return (
    <div className="paper mx-auto w-full max-w-[34rem] overflow-hidden border">
      {car.photo && <CarPhoto photo={car.photo} name={`${brand} ${model}`} model={model} first />}
      <div className="p-5 sm:p-7">
        <p className="text-sm text-muted-foreground">On the road in {placeName}</p>
        <h2 className="text-xl font-bold leading-snug">
          {brand} {model} {variant}
        </h2>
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
  );
}
