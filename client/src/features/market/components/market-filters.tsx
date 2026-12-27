"use client";

import { useId } from "react";

import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MARKET_METRICS } from "@/services/fairquote";
import type { MarketState } from "../hooks/use-market";
import { METRICS, RANGES } from "../lib/metrics";

/** Which car, where, for whom, and which figure over how long. */
export function MarketFilters({ state }: { state: MarketState }) {
  const { filters, cities, variants, city } = state;
  const { purchase, setPurchase, setFilters, metric, months } = filters;
  const byPurchase = metric === "payable" || metric === "paid";
  return (
    <div className="grid gap-4 rounded-xl border bg-card p-5 shadow-sm sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
      <Picker
        label="Car variant"
        value={purchase.variantId}
        onChange={(variantId) => setPurchase({ variantId })}
        options={variants.map((car) => ({ value: car.id, label: car.name }))}
      />
      <Picker
        label="City"
        value={city?.id ?? ""}
        onChange={(next) => setFilters({ city: next })}
        options={cities.map((one) => ({ value: one.id, label: `${one.name}, ${one.stateName}` }))}
      />
      <Picker
        label="Figure"
        value={metric}
        onChange={(next) =>
          setFilters({ metric: MARKET_METRICS.find((one) => one === next) ?? null })
        }
        options={MARKET_METRICS.map((one) => ({ value: one, label: METRICS[one].label }))}
      />
      {byPurchase && (
        <>
          <OwnerTypeField
            value={purchase.ownerType}
            onChange={(ownerType) => setPurchase({ ownerType })}
          />
          <SegmentedControl
            label="Paying by"
            value={purchase.payment}
            onValueChange={(payment) => setPurchase({ payment })}
            options={[
              { value: "cash", label: "Cash" },
              { value: "loan", label: "Loan" },
            ]}
          />
        </>
      )}
      <SegmentedControl
        label="Months back"
        value={months}
        onValueChange={(next) => setFilters({ months: next })}
        options={RANGES.map((range) => ({ value: range, label: range }))}
      />
    </div>
  );
}

function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-10 w-full">
          <SelectValue placeholder="Choose one" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
