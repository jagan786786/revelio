"use client";

import { Search } from "lucide-react";
import { useId } from "react";

import { FilterSelect } from "@/components/shared/filter-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fuelLabel } from "@/lib/car-labels";
import { formatCarPrice } from "@/lib/format";
import type { CarsPageState } from "../hooks/use-cars-page";

const LAKH = 100_000;
/** The far end of the slider means "any price". */
const ANY = 40;
const LEAST = 5;

/** What to look for: typed, by brand, by fuel, and up to an on-road price. */
export function CarFilters({ state }: { state: CarsPageState }) {
  const id = useId();
  const { filters, setFilters } = state;
  const most = filters.to === null ? ANY : Math.min(ANY, Math.max(LEAST, filters.to / LAKH));
  return (
    <div role="search" aria-label="Cars" className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-q`} className="text-sm font-semibold">
          Car or brand
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id={`${id}-q`}
            type="search"
            placeholder="Creta, Nexon, Swift"
            className="h-11 pl-9"
            value={filters.q}
            onChange={(event) => setFilters({ q: event.target.value })}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-4 [&>*]:min-w-0">
        <FilterSelect
          label="Brand"
          allLabel="Every brand"
          value={filters.brand}
          options={state.brands.map((brand) => ({ value: brand, label: brand }))}
          onChange={(brand) => setFilters({ brand })}
        />
        <FilterSelect
          label="Fuel"
          allLabel="Every fuel"
          value={filters.fuel}
          options={state.fuels.map((fuel) => ({ value: fuel, label: fuelLabel[fuel] }))}
          onChange={(fuel) => setFilters({ fuel })}
        />
      </div>
      <div>
        <label htmlFor={`${id}-most`} className="flex justify-between gap-3 text-sm font-semibold">
          On-road, up to
          <output htmlFor={`${id}-most`} className="tabular-nums text-primary">
            {filters.to === null ? "Any price" : formatCarPrice(filters.to)}
          </output>
        </label>
        <input
          id={`${id}-most`}
          type="range"
          min={LEAST}
          max={ANY}
          step={1}
          value={most}
          aria-valuetext={filters.to === null ? "Any price" : formatCarPrice(filters.to)}
          onChange={(event) => {
            const lakh = Number(event.target.value);
            setFilters({ from: null, to: lakh >= ANY ? null : lakh * LAKH });
          }}
          className="mt-3 h-6 w-full cursor-pointer accent-primary"
        />
      </div>
      {state.filtered && (
        <Button variant="outline" className="w-full" onClick={state.clearFilters}>
          Show every car
        </Button>
      )}
    </div>
  );
}
