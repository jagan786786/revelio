import { MapPin } from "lucide-react";

import { formatLakhs } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Showroom } from "@/services/fairquote";

type ShowroomMapProps = {
  showrooms: Showroom[];
  radiusKm: number;
  onSelect: (showroomId: string) => void;
};

/** Illustrative map layout until a real maps provider is wired in. */
export function ShowroomMap({ showrooms, radiusKm, onSelect }: ShowroomMapProps) {
  return (
    <section className="relative overflow-hidden rounded-xl border bg-accent/40 p-5 sm:p-8">
      <div
        aria-hidden
        className="absolute inset-0 opacity-60 [background-image:linear-gradient(var(--color-border)_1px,transparent_1px),linear-gradient(90deg,var(--color-border)_1px,transparent_1px)] [background-size:48px_48px]"
      />
      <div className="relative">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Showroom map
        </p>
        <h2 className="mt-1 font-bold">Within {radiusKm} km</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {showrooms.map((showroom, index) => (
            <li key={showroom.id}>
              <button
                type="button"
                onClick={() => onSelect(showroom.id)}
                className={cn(
                  "w-full rounded-lg border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  index === 0 && "border-success/60",
                )}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <MapPin className="size-4" aria-hidden />
                </span>
                <span className="mt-2 block truncate text-xs font-semibold">{showroom.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {showroom.distanceKm} km · {formatLakhs(showroom.effectivePrice)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          Illustrative layout · select a showroom to see its price details
        </p>
      </div>
    </section>
  );
}
