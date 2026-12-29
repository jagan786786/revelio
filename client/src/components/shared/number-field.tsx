"use client";

import { useId } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { AmountInput } from "./amount-input";

type NumberFieldProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  /** "₹" goes in front; anything else behind. */
  unit: string;
  hint?: string;
  /** Why the value can't be used. */
  problem?: string | null;
  /** Shown in a box that starts empty. */
  placeholder?: string;
};

/** A labelled number with its unit. */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  hint,
  problem,
  placeholder,
}: NumberFieldProps) {
  const id = useId();
  const note = problem ?? hint;
  const before = unit === "₹";
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm text-muted-foreground",
            before ? "left-3" : "right-3",
          )}
        >
          {unit}
        </span>
        <AmountInput
          id={id}
          amount={value}
          onAmountChange={onChange}
          step="any"
          placeholder={placeholder}
          startEmpty={placeholder !== undefined}
          aria-invalid={Boolean(problem)}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn("h-10 tabular-nums", before ? "pl-7" : "pr-20")}
        />
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={cn("text-xs", problem ? "text-destructive" : "text-muted-foreground")}
        >
          {note}
        </p>
      )}
    </div>
  );
}
