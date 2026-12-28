"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";
import type { CarOnSale } from "@/services/fairquote";
import { distinct } from "../lib/cars";

/** Every car, under its brand. The phone's own list, which is the easiest one to use there. */
export function CarPicker({
  label,
  prompt,
  cars,
  without,
  onPick,
  className,
}: {
  label: string;
  /** What it says while closed. */
  prompt: string;
  cars: readonly CarOnSale[];
  /** Compared already. */
  without: readonly string[];
  onPick: (variantId: string) => void;
  className?: string;
}) {
  const id = useId();
  const free = cars.filter(({ variant }) => !without.includes(variant.id));
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value=""
        onChange={(event) => event.target.value !== "" && onPick(event.target.value)}
        className={cn(
          "h-11 w-full min-w-0 cursor-pointer truncate rounded-md border bg-card px-2 text-sm font-semibold text-primary",
          className,
        )}
      >
        <option value="">{prompt}</option>
        {distinct(free.map(({ variant }) => variant.brand)).map((brand) => (
          <optgroup key={brand} label={brand}>
            {free
              .filter(({ variant }) => variant.brand === brand)
              .map(({ variant }) => (
                <option key={variant.id} value={variant.id}>
                  {variant.model} {variant.variant}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </>
  );
}
