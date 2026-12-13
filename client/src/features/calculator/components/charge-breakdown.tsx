"use client";

import { Ban, ChevronDown, Scale, ShieldCheck, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { ChargeExplanation } from "@/components/shared/charge-explanation";
import { SectionCard } from "@/components/shared/section-card";
import type { Tone } from "@/components/shared/stat-tile";
import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  chargeBuckets,
  groupByBucket,
  type ChargeBucket,
  type FairPrice,
} from "@/services/fairquote";

export const bucketMeta: Record<
  ChargeBucket,
  { icon: LucideIcon; tone: Tone; description: string; totalLabel: string }
> = {
  fixed: {
    icon: ShieldCheck,
    tone: "success",
    description: "Set by law or the manufacturer. The same at every showroom.",
    totalLabel: "Total",
  },
  range: {
    icon: Scale,
    tone: "warning",
    description: "A market price. Compare the same cover outside the showroom.",
    totalLabel: "Range",
  },
  optional: {
    icon: Ban,
    tone: "danger",
    description: "Dealer extras, not required to register the car. Fair price: ₹0.",
    totalLabel: "Fair",
  },
};

/** One titled card per kind of charge, each line expandable to the reason behind it. */
export function ChargeBreakdown({ price }: { price: FairPrice }) {
  const [openLine, setOpenLine] = useState<string | null>(null);
  const groups = groupByBucket(
    price.lines.filter((line) => line.bucket !== "fixed" || line.fairAmount > 0),
  );

  return (
    <div className="space-y-4">
      {groups.map(({ bucket, lines }) => {
        const meta = bucketMeta[bucket];
        const info = chargeBuckets.find((item) => item.id === bucket);
        const total =
          bucket === "range"
            ? `${formatRupees(price.insuranceLow)} – ${formatRupees(price.insuranceHigh)}`
            : bucket === "optional"
              ? "₹0"
              : formatRupees(lines.reduce((sum, line) => sum + line.fairAmount, 0));

        return (
          <SectionCard
            key={bucket}
            id={`bucket-${bucket}`}
            icon={meta.icon}
            tone={meta.tone}
            title={info?.title ?? bucket}
            description={meta.description}
            aside={
              <div className="text-right">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {meta.totalLabel}
                </p>
                <p className="whitespace-nowrap font-extrabold tabular-nums">{total}</p>
              </div>
            }
            bodyClassName="py-1"
          >
            <ul className="divide-y">
              {lines.map((line) => {
                const open = openLine === line.id;
                return (
                  <li key={line.id} className="py-2">
                    <button
                      type="button"
                      onClick={() => setOpenLine(open ? null : line.id)}
                      aria-expanded={open}
                      className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/60"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{line.label}</span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {line.source}
                        </span>
                      </span>
                      {bucket === "optional" && line.dealerAmount > 0 ? (
                        <span className="text-right text-sm tabular-nums">
                          <span className="block text-[11px] text-muted-foreground">
                            Often quoted
                          </span>
                          <span className="font-semibold text-danger line-through decoration-danger/60">
                            {formatRupees(line.dealerAmount)}
                          </span>
                        </span>
                      ) : (
                        <span className="text-sm font-semibold tabular-nums">
                          {formatRupees(line.fairAmount)}
                        </span>
                      )}
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                          open && "rotate-180",
                        )}
                        aria-hidden
                      />
                    </button>
                    {open && (
                      <div className="mt-2 duration-200 animate-in fade-in slide-in-from-top-1 motion-reduce:animate-none">
                        <ChargeExplanation line={line} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        );
      })}
    </div>
  );
}
