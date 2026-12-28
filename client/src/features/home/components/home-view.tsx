import { RefreshCw } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageGuide } from "@/components/shared/page-guide";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { CarCard, CarCardsSkeleton, sayShowrooms } from "@/features/cars";
import { PricedStates } from "@/features/place";
import type { HomePageState } from "../hooks/use-home-page";
import { headingFor } from "../lib/budgets";
import { BesideEachOther } from "./beside-each-other";
import { Hero } from "./hero";
import { MarkedQuote } from "./marked-quote";

/** The front page: find a car and what it really costs, compare it, or have a quote checked. */
export function HomeView({ state }: { state: HomePageState }) {
  return (
    <>
      <Hero state={state} />
      <div className="container-page">
        <PageGuide className="pt-6" />
        <OnSale state={state} />
        <BesideEachOther models={state.beside} />
        <MarkedQuote />
      </div>
    </>
  );
}

function OnSale({ state }: { state: HomePageState }) {
  const { status, shown, placeName } = state;
  if (status === "no-place") return null;
  return (
    <section aria-labelledby="on-sale" className="pt-8 sm:pt-12">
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
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
