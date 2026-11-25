"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const STEPS = ["Reading your quote", "Checking Telangana rules", "Comparing market rates"];
/** Three steps across the ~900 ms demo upload. */
const STEP_MS = 280;

export function ProcessingSteps() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setActive((step) => Math.min(step + 1, STEPS.length)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-sm text-left">
      <p className="mb-4 text-base font-semibold">Reading your quote…</p>
      <ol className="space-y-3">
        {STEPS.map((step, index) => {
          const done = active > index;
          const current = active === index;
          return (
            <li key={step} className="flex items-center gap-3 text-sm">
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                  done && "bg-success text-success-foreground",
                  current && "animate-pulse bg-accent text-primary",
                  !done && !current && "bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
              </span>
              <span className={done || current ? "text-foreground" : "text-muted-foreground"}>
                {step}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
