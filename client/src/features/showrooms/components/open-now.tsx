"use client";

import { useState } from "react";

import { openState } from "@/lib/opening-hours";
import { cn } from "@/lib/utils";

/** Open or closed at this moment by the showroom's usual hours, with the hours themselves. */
export function OpenNow({ hours, className }: { hours: string | null; className?: string }) {
  const [now] = useState(() => new Date());
  if (hours === null) return null;
  const state = openState(hours, now);
  return (
    <span className={cn("block", className)}>
      {state && (
        <span className="flex items-baseline gap-2 font-semibold">
          <span
            aria-hidden
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              state.open ? "bg-success" : "bg-muted-foreground/50",
            )}
          />
          <span>
            {state.open ? `Open now, until ${state.until}` : `Closed now, opens ${state.opens}`}
          </span>
        </span>
      )}
      <span className={cn("block text-muted-foreground", state && "pl-[1.125rem]")}>{hours}</span>
    </span>
  );
}
