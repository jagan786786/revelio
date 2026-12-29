"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { BUDGETS, searchHref, type BudgetId } from "../lib/budgets";

const FIELD =
  "h-9 w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent pr-6 text-[17px] font-semibold outline-offset-4";

/** Finds cars by brand, by budget, by name, or by all three. */
export function SearchCars({ brands }: { brands: string[] }) {
  const id = useId();
  const router = useRouter();
  const [brand, setBrand] = useState("");
  const [budget, setBudget] = useState<BudgetId>("any");
  const [name, setName] = useState("");
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(`${routes.cars}${searchHref({ brand, budget, name })}`);
      }}
      className="grid grid-cols-2 rounded-2xl border bg-card shadow-[0_18px_40px_-14px_rgba(16,34,61,0.35)] lg:grid-cols-[1fr_1fr_1.35fr_auto] [&>*]:min-w-0"
    >
      <Field id={`${id}-brand`} label="Brand" className="border-r" choice>
        <select
          id={`${id}-brand`}
          value={brand}
          onChange={(event) => setBrand(event.target.value)}
          className={FIELD}
        >
          <option value="">Every brand</option>
          {brands.map((one) => (
            <option key={one}>{one}</option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-budget`} label="On-road budget" className="lg:border-r" choice>
        <select
          id={`${id}-budget`}
          value={budget}
          onChange={(event) => setBudget(event.target.value as BudgetId)}
          className={FIELD}
        >
          {BUDGETS.map((one) => (
            <option key={one.id} value={one.id}>
              {one.id === "any" ? "Any price" : one.label}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${id}-name`} label="Car name" className="max-lg:col-span-2 max-lg:border-t">
        <input
          id={`${id}-name`}
          type="search"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Creta, Nexon, Swift"
          className="h-9 w-full min-w-0 bg-transparent text-[17px] font-semibold outline-offset-4 placeholder:font-normal placeholder:text-muted-foreground"
        />
      </Field>
      <div className="p-3 max-lg:col-span-2 max-lg:pt-0 lg:self-center">
        <Button type="submit" className="h-14 w-full px-8 text-lg font-bold">
          Show cars
        </Button>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  choice = false,
  className = "",
  children,
}: {
  id: string;
  label: string;
  /** It opens a list. */
  choice?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative px-4 py-3.5 sm:px-6 sm:py-4 ${className}`}>
      <label htmlFor={id} className="block text-sm text-muted-foreground">
        {label}
      </label>
      {children}
      {choice && (
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute bottom-6 right-4 size-4 text-muted-foreground sm:right-5"
        />
      )}
    </div>
  );
}
