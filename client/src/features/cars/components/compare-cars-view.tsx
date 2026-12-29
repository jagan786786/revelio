import { RefreshCw, Share2, X } from "lucide-react";
import Link from "next/link";

import { CarPhoto } from "@/components/shared/car-photo";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NamePlate } from "@/components/shared/name-plate";
import { SignHeader } from "@/components/shared/sign-header";
import { Button } from "@/components/ui/button";
import { formatCarPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CarOnSale } from "@/services/fairquote";
import type { CompareCarsState } from "../hooks/use-compare-cars";
import { anyPhoto, byModel, carHref, priceOf } from "../lib/cars";
import { compareRows, inShort, MOST_CARS, splitRows, titleOf, type Row } from "../lib/compare";
import { CarPicker } from "./car-picker";

/** Cars side by side: any brand, the better figure of each row marked. */
export function CompareCarsView({ state }: { state: CompareCarsState }) {
  const { compared, placeName } = state;
  const cars = compared.map(({ car }) => car);
  const title = cars.length === 0 ? "Compare cars" : titleOf(cars);
  const short = inShort(compared);
  const { shown, unknown } = splitRows(compareRows(compared));
  return (
    <>
      <SignHeader
        title={title}
        description={
          cars.length === 0
            ? "Up to three cars of any brand: price, loan, size, mileage and the nearest showroom."
            : `Prices on the road in ${placeName}. The better figure in a row is marked yellow.`
        }
        actions={
          cars.length > 1 && (
            <Button
              variant="outline"
              className="h-11 border-2 border-ink px-5 font-bold"
              onClick={() => state.share(title)}
            >
              <Share2 aria-hidden /> Share
            </Button>
          )
        }
      />
      {state.loading && <CardSkeleton label="Loading cars…" />}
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
      {!state.loading && !state.error && cars.length === 0 && <Start state={state} />}
      {cars.length > 0 && <Table state={state} rows={shown} />}
      {unknown.length > 0 && cars.length > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Not known yet for these cars: {unknown.join(", ")}. We add a figure only once we have
          checked it.
        </p>
      )}
      {short && (
        <p className="mt-8 rounded-xl bg-background p-5 text-[17px] sm:px-7">
          <strong>In short:</strong> {short}
        </p>
      )}
    </>
  );
}

/** Nothing chosen yet: the first car, from a list or from the cheapest models. */
function Start({ state }: { state: CompareCarsState }) {
  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <CarPicker
          label="First car"
          prompt="Choose the first car"
          cars={state.all}
          without={[]}
          onPick={state.add}
          className="h-12 border-2 border-primary px-3 text-base"
        />
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {byModel(state.all)
          .slice(0, 8)
          .map(({ key, brand, model, cars: [car] }) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => car && state.add(car.variant.id)}
                className="group flex size-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left hover:border-primary focus-visible:outline-offset-2"
              >
                <NamePlate
                  {...{ brand, model }}
                  electric={car?.variant.fuel === "electric"}
                  className="w-full flex-1"
                />
                <span className="flex w-full flex-wrap justify-between gap-x-3 px-4 py-3 text-sm font-semibold sm:px-5">
                  {car && <span className="tabular-nums">{formatCarPrice(priceOf(car))}</span>}
                  <span className="text-primary group-hover:underline">Add</span>
                </span>
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}

/** On a computer the names of the rows have a column of their own. */
const COLUMNS = [
  "",
  "grid-cols-1 md:grid-cols-[20%_minmax(0,1fr)]",
  "grid-cols-2 md:grid-cols-[20%_repeat(2,minmax(0,1fr))]",
  "grid-cols-3 md:grid-cols-[20%_repeat(3,minmax(0,1fr))]",
] as const;

/**
 * A table drawn as a grid, so that three cars fit on a phone without scrolling sideways: there each
 * row's name goes above its figures. The roles keep it a table for a screen reader.
 */
function Table({ state, rows }: { state: CompareCarsState; rows: Row[] }) {
  const { compared, canAdd } = state;
  const photos = anyPhoto(compared.map(({ car }) => car));
  const row = cn("grid", COLUMNS[compared.length + (canAdd ? 1 : 0)]);
  const cell = "min-w-0 break-words px-1.5 text-left md:px-4";
  return (
    <table role="table" className="block w-full">
      <thead role="rowgroup" className="block">
        <tr role="row" className={cn(row, "pb-4")}>
          <td role="cell" className="hidden md:block" />
          {compared.map(({ car }) => (
            <th
              key={car.variant.id}
              role="columnheader"
              scope="col"
              // Its four lines are lines of the whole row: a long name in one column moves the buttons
              // of all of them, so they stay level.
              className={cn(cell, "row-span-4 grid grid-rows-subgrid font-normal")}
            >
              <CarHead car={car} state={state} photos={photos} />
            </th>
          ))}
          {canAdd && (
            <td role="cell" className={cn(cell, "row-span-4")}>
              <AddCar state={state} />
            </td>
          )}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block">
        {rows.map(({ label, hint, cells }, index) => (
          <tr key={label} role="row" className={cn(row, "border-t py-2.5 md:py-3.5")}>
            <th
              role="rowheader"
              scope="row"
              className="col-span-full px-1.5 pb-0.5 text-left text-xs font-medium text-muted-foreground md:col-span-1 md:p-0 md:text-base"
            >
              {label}
              {hint && <span className="ml-1 font-normal md:ml-0 md:block md:text-sm">{hint}</span>}
            </th>
            {cells.map(({ text, best }, position) => (
              <td
                key={compared[position]?.car.variant.id}
                role="cell"
                className={cn(
                  cell,
                  "text-[15px] tabular-nums md:text-base",
                  index === 0 && "font-bold md:text-xl",
                )}
              >
                {best ? (
                  <mark className="bg-highlight py-0.5 font-bold text-ink [box-decoration-break:clone] [box-shadow:0.3em_0_0_var(--highlight),-0.3em_0_0_var(--highlight)]">
                    {text}
                    <span className="sr-only"> (best)</span>
                  </mark>
                ) : (
                  text
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Four lines: the photo, the brand with its cross, the name, and changing the car. */
function CarHead({
  car: { variant, photo },
  state,
  photos,
}: {
  car: CarOnSale;
  state: CompareCarsState;
  photos: boolean;
}) {
  return (
    <>
      <span className={cn("block max-w-64", photos && "pb-2")}>
        {photos && (
          <CarPhoto
            photo={photo}
            name={`${variant.brand} ${variant.model}`}
            model={variant.model}
            className="rounded-lg"
            creditClassName="px-0"
          />
        )}
      </span>
      <span className="flex min-h-11 items-center justify-between gap-1 text-sm text-muted-foreground">
        <span className="min-w-0">{variant.brand}</span>
        <button
          type="button"
          aria-label={`Remove the ${variant.name}`}
          onClick={() => state.remove(variant.id)}
          className="-mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted hover:text-ink"
        >
          <X className="size-[18px]" aria-hidden />
        </button>
      </span>
      <Link
        href={state.link(carHref(variant.id))}
        className="block font-bold leading-tight hover:text-primary hover:underline sm:text-xl"
      >
        {variant.model} {variant.variant}
      </Link>
      <span className="block pt-2.5">
        <CarPicker
          label={`Change the ${variant.name}`}
          prompt="Change car"
          cars={state.all}
          without={state.compared.map(({ car }) => car.variant.id)}
          onPick={(next) => state.change(variant.id, next)}
          className="px-1 sm:max-w-48 sm:px-2"
        />
      </span>
    </>
  );
}

function AddCar({ state }: { state: CompareCarsState }) {
  return (
    <div className="flex h-full min-h-32 flex-col justify-center rounded-xl border-2 border-dashed p-1 sm:p-4">
      <CarPicker
        label="Add a car"
        prompt="Add a car"
        cars={state.all}
        without={state.compared.map(({ car }) => car.variant.id)}
        onPick={state.add}
        className="px-0.5 sm:px-2"
      />
      <span className="mt-2 hidden text-center text-xs text-muted-foreground sm:block">
        Any brand, {MOST_CARS} at most
      </span>
    </div>
  );
}
