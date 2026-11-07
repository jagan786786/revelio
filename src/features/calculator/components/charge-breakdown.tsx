"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { ChargeExplanation } from "@/components/shared/charge-explanation";
import { SourceNote } from "@/components/shared/source-note";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import { chargeBuckets, groupByBucket, type FairPrice } from "@/services/fairquote";

const bucketMeta = {
  fixed: {
    tag: "Required",
    variant: "success",
    totalLabel: "Must pay",
    note: "Same at every showroom",
  },
  range: {
    tag: "Shop around",
    variant: "warning",
    totalLabel: "Typical range",
    note: "Varies by insurer",
  },
  optional: { tag: "Your choice", variant: "danger", totalLabel: null, note: "Fair amount is ₹0" },
} as const;

export function ChargeBreakdown({ price }: { price: FairPrice }) {
  const [openLine, setOpenLine] = useState<string | null>(null);
  const groups = groupByBucket(
    price.lines.filter((line) => line.bucket !== "fixed" || line.fairAmount > 0),
  );

  return (
    <Card>
      <CardContent className="divide-y p-0">
        {groups.map(({ bucket, lines }) => {
          const meta = bucketMeta[bucket];
          const info = chargeBuckets.find((item) => item.id === bucket);
          const total =
            bucket === "range"
              ? `${formatRupees(price.insuranceLow)} – ${formatRupees(price.insuranceHigh)}`
              : formatRupees(lines.reduce((sum, line) => sum + line.fairAmount, 0));

          return (
            <section key={bucket} aria-labelledby={`bucket-${bucket}`} className="p-5 sm:p-6">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 id={`bucket-${bucket}`} className="text-sm font-bold uppercase tracking-wide">
                    {info?.title}
                  </h2>
                  <Badge variant={meta.variant}>{meta.tag}</Badge>
                </div>
                <span className="text-xs text-muted-foreground">{meta.note}</span>
              </div>
              <ul className="divide-y">
                {lines.map((line) => {
                  const open = openLine === line.id;
                  return (
                    <li key={line.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => setOpenLine(open ? null : line.id)}
                        aria-expanded={open}
                        className="flex w-full items-center gap-3 text-left"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{line.label}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {line.source}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">
                          {bucket === "optional" ? "₹0" : formatRupees(line.fairAmount)}
                        </span>
                        <ChevronDown
                          className={cn(
                            "size-4 shrink-0 text-muted-foreground transition-transform",
                            open && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                      {open && (
                        <div className="mt-3">
                          <ChargeExplanation line={line} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {meta.totalLabel && (
                <div className="mt-2 flex items-center justify-between border-t pt-3 text-sm font-semibold">
                  <span>{meta.totalLabel}</span>
                  <span className="tabular-nums">{total}</span>
                </div>
              )}
              {info && <SourceNote>{info.source}</SourceNote>}
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}
