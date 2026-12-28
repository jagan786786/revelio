import { RefreshCw, Share2, X } from "lucide-react";
import Link from "next/link";

import { CarPhoto } from "@/components/shared/car-photo";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { formatCarPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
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
      <PageHeader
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
                className="block w-full cursor-pointer rounded-xl border bg-card p-4 text-left hover:border-primary"
              >
                <span className="block text-xs text-muted-foreground">{brand}</span>
                <span className="block font-bold">{model}</span>
                {car && (
                  <span className="mt-1 block text-sm tabular-nums text-muted-foreground">
                    {formatCarPrice(priceOf(car))}
                  </span>
                )}
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}

const COLUMNS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3"] as const;

/**
 * On a computer an ordinary table. On a phone each row's name goes above its figures, so three cars fit
 * without scrolling sideways; the roles keep it a table for a screen reader there too.
 */
function Table({ state, rows }: { state: CompareCarsState; rows: Row[] }) {
  const { compared, all } = state;
  const ids = compared.map(({ car }) => car.variant.id);
  const photos = anyPhoto(compared.map(({ car }) => car));
  const columns = compared.length + (state.canAdd ? 1 : 0);
  const row = cn("grid md:table-row", COLUMNS[columns]);
  const cell = "min-w-0 px-1.5 text-left align-top break-words md:table-cell md:px-4";
  return (
    <table role="table" className="block w-full table-fixed md:table">
      <thead role="rowgroup" className="block md:table-header-group">
        <tr role="row" className={row}>
          <td role="cell" className="hidden md:table-cell md:w-[20%]" />
          {compared.map(({ car }) => (
            <th
              key={car.variant.id}
              role="columnheader"
              scope="col"
              className={cn(cell, "pb-4 font-normal")}
            >
              {photos && (
                <span className="mb-2 block max-w-64">
                  <CarPhoto
                    photo={car.photo}
                    name={`${car.variant.brand} ${car.variant.model}`}
                    model={car.variant.model}
                    className="rounded-lg"
                    creditClassName="px-0"
                  />
                </span>
              )}
              <span className="block text-sm text-muted-foreground">{car.variant.brand}</span>
              <Link
                href={state.link(carHref(car.variant.id))}
                className="block font-bold leading-tight hover:text-primary hover:underline sm:text-xl"
              >
                {car.variant.model} {car.variant.variant}
              </Link>
              <span className="mt-2 flex flex-wrap items-center gap-1 sm:flex-nowrap">
                <CarPicker
                  label={`Change the ${car.variant.name}`}
                  prompt="Change car"
                  cars={all}
                  without={ids}
                  onPick={(next) => state.change(car.variant.id, next)}
                  className="px-1 sm:max-w-40 sm:px-2"
                />
                <button
                  type="button"
                  aria-label={`Remove the ${car.variant.name}`}
                  onClick={() => state.remove(car.variant.id)}
                  className="flex h-11 w-full shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-ink sm:w-11"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </span>
            </th>
          ))}
          {state.canAdd && (
            <td role="cell" className={cn(cell, "pb-4")}>
              <div className="flex h-full min-h-32 flex-col justify-center rounded-xl border-2 border-dashed p-1 sm:p-4">
                <CarPicker
                  label="Add a car"
                  prompt="Add a car"
                  cars={all}
                  without={ids}
                  onPick={state.add}
                  className="px-0.5 sm:px-2"
                />
                <span className="mt-2 hidden text-center text-xs text-muted-foreground sm:block">
                  Any brand, {MOST_CARS} at most
                </span>
              </div>
            </td>
          )}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block md:table-row-group">
        {rows.map(({ label, hint, cells }, index) => (
          <tr key={label} role="row" className={cn(row, "border-t py-2.5 md:py-0")}>
            <th
              role="rowheader"
              scope="row"
              className="col-span-full px-1.5 pb-0.5 text-left text-xs font-medium text-muted-foreground md:py-3.5 md:pl-0 md:text-base"
            >
              {label}
              {hint && <span className="ml-1 font-normal md:ml-0 md:block md:text-sm">{hint}</span>}
            </th>
            {cells.map(({ text, best }, position) => (
              <td
                key={ids[position]}
                role="cell"
                className={cn(
                  cell,
                  "text-[15px] tabular-nums md:py-3.5 md:text-base",
                  index === 0 && "font-bold md:text-xl",
                )}
              >
                {best ? (
                  <mark className="bg-highlight px-1.5 py-0.5 font-bold text-ink [box-decoration-break:clone]">
                    {text}
                    <span className="sr-only"> (best)</span>
                  </mark>
                ) : (
                  text
                )}
              </td>
            ))}
            {state.canAdd && <td role="cell" className="hidden md:table-cell" />}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
