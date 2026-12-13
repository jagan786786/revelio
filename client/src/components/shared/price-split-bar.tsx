import { formatRupees } from "@/lib/format";
import type { SplitPart } from "@/lib/price-split";
import { cn } from "@/lib/utils";

const partColor: Record<SplitPart["id"], string> = {
  "ex-showroom": "bg-primary",
  government: "bg-[oklch(0.7_0.12_255)]",
  insurance: "bg-[oklch(0.78_0.14_80)]",
  "add-ons": "bg-danger",
};

/**
 * One bar for the whole price, split into what it pays for. Reads in a glance: the car
 * itself, the state's charges, insurance and, on a dealer quote, the add-ons.
 */
export function PriceSplitBar({
  parts,
  className,
  compact = false,
}: {
  parts: SplitPart[];
  className?: string;
  compact?: boolean;
}) {
  const visible = parts.filter((part) => part.amount > 0);
  const total = visible.reduce((sum, part) => sum + part.amount, 0);
  if (total === 0) return null;
  const share = (amount: number) => (amount / total) * 100;

  return (
    <figure className={className}>
      <div
        role="img"
        aria-label={visible
          .map((part) => `${part.label} ${Math.round(share(part.amount))}%`)
          .join(", ")}
        className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
      >
        {visible.map((part) => (
          <span
            key={part.id}
            className={cn("h-full transition-[width] duration-500 ease-out", partColor[part.id])}
            style={{ width: `${String(Math.max(share(part.amount), 1.5))}%` }}
          />
        ))}
      </div>
      <figcaption
        className={cn(
          "mt-3 grid gap-x-4 gap-y-2 text-xs",
          compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {visible.map((part) => (
          <span key={part.id} className="flex min-w-0 items-start gap-2">
            <span
              aria-hidden
              className={cn("mt-1 size-2 shrink-0 rounded-full", partColor[part.id])}
            />
            <span className="min-w-0">
              <span className="block truncate text-muted-foreground">{part.label}</span>
              <span className="block font-semibold tabular-nums text-foreground">
                {formatRupees(part.amount)}
                <span className="ml-1 font-normal text-muted-foreground">
                  {Math.round(share(part.amount))}%
                </span>
              </span>
            </span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
