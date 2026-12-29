import { CarFront, RefreshCw } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SignHeader } from "@/components/shared/sign-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { sayShowrooms } from "../hooks/use-brand-showrooms";
import type { CarsPageState } from "../hooks/use-cars-page";
import { MOST_CARS } from "../lib/compare";
import { CarCard, CarCardsSkeleton } from "./car-card";
import { CarFilters } from "./car-filters";
import { CompareTray } from "./compare-tray";

/** Every car, cheapest first, with what narrows them and the ones picked to compare. */
export function CarsView({ state }: { state: CarsPageState }) {
  const { models, count, picked } = state;
  return (
    <div className={cn(picked.length > 0 && "pb-20")}>
      <SignHeader
        title={state.placeName ? `New cars in ${state.placeName}` : "New cars"}
        description="What each car really costs on the road: tax, registration and insurance are in the price. Lowest first."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_1fr] lg:gap-8 [&>*]:min-w-0">
        <div className="lg:sticky lg:top-24">
          <CarFilters state={state} />
        </div>
        <div>
          {state.loading && <CarCardsSkeleton />}
          {state.error && (
            <div role="alert">
              <EmptyState
                icon={RefreshCw}
                title="Cars didn’t load"
                description={state.error.message}
                action={<Button onClick={state.retry}>Try again</Button>}
              />
            </div>
          )}
          {!state.loading && !state.error && (
            <>
              <p role="status" className="mb-4 text-sm font-semibold text-muted-foreground">
                {count === 1 ? "1 car" : `${String(count)} cars`}
                {models.length !== count && ` in ${String(models.length)} models`}
              </p>
              {models.length === 0 && (
                <EmptyState
                  icon={CarFront}
                  title="No car matches"
                  description="Try a higher price, another brand, or fewer words."
                  action={
                    <Button variant="outline" onClick={state.clearFilters}>
                      Show every car
                    </Button>
                  }
                />
              )}
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {models.map((model) => (
                  <li key={model.key} className="grid min-w-0">
                    <CarCard
                      model={model}
                      showrooms={sayShowrooms(state.nearBrand(model.brand))}
                      photos={state.photos}
                      link={state.link}
                      action={<Pick model={model} state={state} />}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <CompareTray picked={picked} link={state.link} onClear={state.clearPicked} />
    </div>
  );
}

/** Picks the car the card is about: the model's cheapest of those shown. */
function Pick({ model, state }: { model: CarsPageState["models"][number]; state: CarsPageState }) {
  const [car] = model.cars;
  if (!car) return null;
  const on = state.picked.some(({ variant }) => variant.id === car.variant.id);
  const off = !on && state.full;
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-2.5 border-t px-4 text-sm font-semibold hover:bg-muted sm:px-5",
        off && "cursor-not-allowed text-muted-foreground",
      )}
    >
      <input
        type="checkbox"
        checked={on}
        disabled={off}
        onChange={() => state.toggle(car.variant.id)}
        className="size-[18px] accent-primary"
      />
      Compare<span className="sr-only"> the {model.key}</span>
      {off && <span className="ml-auto text-xs font-normal">{MOST_CARS} at most</span>}
    </label>
  );
}
