"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type SegmentOption<T extends string> = { value: T; label: string; icon?: LucideIcon };

type SegmentedControlProps<T extends string> = {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onValueChange: (value: T) => void;
  hideLabel?: boolean;
  className?: string;
};

/** Single-choice toggle rendered as an accessible radio group. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onValueChange,
  hideLabel = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div className={className}>
      <p className={cn("mb-2 text-sm font-medium", hideLabel && "sr-only")}>{label}</p>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1"
      >
        {options.map(({ value: option, label: optionLabel, icon: Icon }) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onValueChange(option)}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {Icon && <Icon className="size-4" aria-hidden />}
              {optionLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
