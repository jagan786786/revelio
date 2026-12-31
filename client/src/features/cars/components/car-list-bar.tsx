import { X } from "lucide-react";
import { useId, useRef } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CarsPageState } from "../hooks/use-cars-page";
import type { Sort } from "../lib/cars";

const SORT_LABELS: Record<Sort, string> = {
  lowest: "Lowest price",
  highest: "Highest price",
  nearest: "Nearest showroom",
};

/** Above the list: how many cars, in which order, and each filter in use with a way to take it off. */
export function CarListBar({ state }: { state: CarsPageState }) {
  const id = useId();
  const found = useRef<HTMLParagraphElement>(null);
  const { count, models, used } = state;
  /** The button is gone after it, so whoever uses the keyboard goes on from the number of cars. */
  const takeOff = (change: () => void) => {
    change();
    found.current?.focus();
  };
  return (
    <div className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p ref={found} tabIndex={-1} role="status" className="font-semibold outline-none">
          {count === 1 ? "1 car" : `${String(count)} cars`}
          {models.length !== count && ` in ${String(models.length)} models`}
        </p>
        {models.length > 1 && (
          <div className="flex items-center gap-2.5">
            <span id={id} className="text-sm text-muted-foreground">
              Sort by
            </span>
            <Select value={state.sort} onValueChange={(next) => state.setSort(next as Sort)}>
              <SelectTrigger aria-labelledby={id} className="h-11 w-44 bg-card font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SORT_LABELS).map(([sort, label]) => (
                  <SelectItem key={sort} value={sort}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {used.length > 0 && (
        <ul aria-label="Filters in use" className="flex flex-wrap items-center gap-2">
          {used.map(({ label, without }) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => takeOff(() => state.setFilters(without))}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                <span className="sr-only">Take off </span>
                {label}
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
          {used.length > 1 && (
            <li>
              <button
                type="button"
                onClick={() => takeOff(state.clearFilters)}
                className="min-h-11 cursor-pointer px-3 text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
              >
                Clear all
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
