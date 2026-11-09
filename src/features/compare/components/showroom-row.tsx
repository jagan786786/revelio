"use client";

import { ChevronDown, MapPin } from "lucide-react";

import { SourceNote } from "@/components/shared/source-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLakhs, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Showroom } from "@/services/fairquote";
import { ConfidenceBadge } from "./confidence-badge";

const toneVariant = { positive: "success", negative: "warning", neutral: "muted" } as const;

type ShowroomRowProps = {
  showroom: Showroom;
  /** 1-based position in the price ranking. */
  rank: number;
  bestPrice: number;
  expanded: boolean;
  onToggle: () => void;
};

/** One line of the ranked price board, cheapest first. */
export function ShowroomRow({ showroom, rank, bestPrice, expanded, onToggle }: ShowroomRowProps) {
  const difference = showroom.effectivePrice - bestPrice;
  const isBest = rank === 1;
  const provenance =
    showroom.confidence === "verified"
      ? `Verified proforma, ${showroom.verifiedDaysAgo} days ago`
      : "Estimated from recent dealer patterns";

  return (
    <li id={`showroom-${showroom.id}`} className="scroll-mt-24 px-5 py-6 sm:px-7">
      <div className="grid grid-cols-[2.25rem_1fr] gap-x-4 gap-y-4 sm:grid-cols-[2.75rem_1fr_auto]">
        <span
          className={cn(
            "font-display text-3xl leading-none sm:text-4xl",
            isBest ? "text-success" : "text-muted-foreground/60",
          )}
        >
          <span className="sr-only">Rank </span>
          {rank}
        </span>

        <div className="min-w-0">
          <h3 className="text-lg font-bold">{showroom.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            {showroom.area}, {showroom.distanceKm} km away
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ConfidenceBadge showroom={showroom} />
            {showroom.highlights.map((highlight) => (
              <Badge key={highlight.label} variant={toneVariant[highlight.tone]}>
                {highlight.label}
              </Badge>
            ))}
          </div>
        </div>

        <div className="col-start-2 sm:col-start-3 sm:row-start-1 sm:text-right">
          <p className="font-display text-3xl leading-none">
            {formatLakhs(showroom.effectivePrice)}
          </p>
          {isBest ? (
            <p className="mt-2 inline-block -rotate-3 rounded border-2 border-double border-success px-2 py-0.5 text-xs font-bold tracking-wider text-success">
              BEST PRICE
            </p>
          ) : (
            <p className="mt-2 text-sm font-medium text-warning">
              {formatRupees(difference)} more than #1
            </p>
          )}
        </div>

        <div className="col-start-2 sm:col-span-2">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3 text-primary"
            aria-expanded={expanded}
            onClick={onToggle}
          >
            {expanded ? "Hide price details" : "View price details"}
            <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
          </Button>
          {expanded && (
            <div className="mt-2 grid gap-4 rounded-lg bg-muted/60 p-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-semibold">Effective on-road price</p>
                <p className="mt-2 text-lg font-bold tabular-nums">
                  {formatRupees(showroom.effectivePrice)}
                </p>
                <SourceNote>{provenance}</SourceNote>
              </div>
              <div>
                <p className="text-sm font-semibold">Recent price history</p>
                <dl className="mt-2 space-y-1.5">
                  {showroom.history.map((point) => (
                    <div key={point.label} className="flex justify-between gap-3 text-sm">
                      <dt className="text-muted-foreground">{point.label}</dt>
                      <dd className="font-semibold tabular-nums">{formatRupees(point.amount)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
