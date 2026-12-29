import { RefreshCw } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageGuide } from "@/components/shared/page-guide";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { ClosingSign, HowItWorks, InNumbers, OurPromise, Questions } from "@/features/about";
import { CarCard, CarCardsSkeleton, sayShowrooms } from "@/features/cars";
import { PricedStates } from "@/features/place";
import { cn } from "@/lib/utils";
import type { HomePageState } from "../hooks/use-home-page";
import { BUDGETS, headingFor } from "../lib/budgets";
import { AdvertPrice } from "./advert-price";
import { BesideEachOther } from "./beside-each-other";
import { Brands } from "./brands";
import { Hero } from "./hero";
import { MarkedQuote } from "./marked-quote";
import { NearShowrooms } from "./near-showrooms";

/** The front page: find a car, see who sells it, and why to trust the price we show. */
export function HomeView({ state }: { state: HomePageState }) {
  return (
    <>
      <Hero state={state} />
      <div className="container-page">
        <PageGuide className="pt-6" />
        <Brands state={state} />
        <OnSale state={state} />
        <NearShowrooms state={state} />
        <OurPromise />
        <InNumbers />
        <AdvertPrice state={state} />
        <HowItWorks />
        <BesideEachOther models={state.beside} />
        <MarkedQuote />
        <Questions />
      </div>
      <ClosingSign />
    </>
  );
}

function OnSale({ state }: { state: HomePageState }) {
  const { status, shown, placeName } = state;
  if (status === "no-place") return null;
  return (
    <section aria-labelledby="on-sale" className="pt-12 sm:pt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="on-sale" className="font-display text-2xl sm:text-[1.9rem]">
          {status === "ready" ? headingFor(state.budget, placeName) : "On sale near you"}
        </h2>
        {status === "ready" && (
          <Link
            href={routes.cars}
            className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
          >
            All cars
          </Link>
        )}
      </div>
      {status === "ready" && (
        <div
          role="group"
          aria-label="Budget"
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {BUDGETS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={state.budget === id}
              onClick={() => state.setBudget(id)}
              className={cn(
                "h-11 shrink-0 cursor-pointer rounded-full border bg-card px-4 text-sm font-semibold hover:border-ink focus-visible:outline-offset-[-2px]",
                state.budget === id && "border-ink bg-ink text-white",
              )}
            >
              {id === "any" ? "Any price" : label}
            </button>
          ))}
        </div>
      )}
      <div className="mt-5">
        {status === "loading" && <CarCardsSkeleton count={4} />}
        {status === "failed" && (
          <div role="alert">
            <EmptyState
              icon={RefreshCw}
              title="Cars didn’t load"
              description="Check your connection and try again."
              action={<Button onClick={state.retry}>Try again</Button>}
            />
          </div>
        )}
        {status === "no-prices" && (
          <div className="rounded-xl border p-6">
            <p className="font-semibold">No checked prices in {state.stateName} yet</p>
            <p className="mt-1 text-muted-foreground">
              We only show prices we have checked.{" "}
              <Link href={routes.location} className="font-semibold text-primary hover:underline">
                Change location
              </Link>
            </p>
            <PricedStates />
          </div>
        )}
        {status === "ready" && shown.length === 0 && (
          <p className="rounded-xl border p-6 text-muted-foreground">
            We have no car with a checked price in this budget yet.
          </p>
        )}
        <ul className="rail gap-5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((model) => (
            <li key={model.key} className="grid min-w-0">
              <CarCard
                model={model}
                showrooms={sayShowrooms(state.nearBrand(model.brand))}
                photos={state.photos}
              />
            </li>
          ))}
        </ul>
        {state.more > 0 && (
          <p className="mt-6 text-center">
            <Button asChild variant="outline" className="h-11 px-6 font-bold">
              <Link href={routes.cars}>See {state.more} more</Link>
            </Button>
          </p>
        )}
      </div>
    </section>
  );
}
