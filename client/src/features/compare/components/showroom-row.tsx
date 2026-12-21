"use client";

import { ChevronDown, MapPin } from "lucide-react";
import type { ReactNode } from "react";

import { SourceNote } from "@/components/shared/source-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLakhs, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Showroom } from "@/services/fairquote";
import { ConfidenceBadge } from "@/components/shared/confidence-badge";

const toneVariant = { positive: "success", negative: "warning", neutral: "muted" } as const;

type ShowroomRowProps = {
  showroom: Showroom;
  /** 1-based position in the price ranking. */
  rank: number;
  bestPrice: number;
  /** The dearest price on the board, for the bar that shows where this one sits. */
  worstPrice: number;
  expanded: boolean;
  onToggle: () => void;
  /** Shown under the price details when the showroom can be contacted (live API). */
  contact?: ReactNode;
};

/** One line of the ranked price board, cheapest first. */
export function ShowroomRow({
  showroom,
  rank,
  bestPrice,
  worstPrice,
  expanded,
  onToggle,
  contact,
}: ShowroomRowProps) {
  const difference = showroom.effectivePrice - bestPrice;
  const isBest = rank === 1;
  const spread = worstPrice - bestPrice;
  // Where this price sits between the cheapest (short bar) and the dearest (full bar).
  const position = spread > 0 ? 12 + (difference / spread) * 88 : 12;
  const provenance =
    showroom.confidence === "verified"
      ? `Verified proforma, ${showroom.verifiedDaysAgo} days ago`
      : "Estimated from recent dealer patterns";

  return (
    <li
      id={`showroom-${showroom.id}`}
      className={cn(
        "scroll-mt-24 px-5 py-4 transition-colors duration-200 hover:bg-muted/30 sm:px-6",
        isBest && "bg-success-soft/40 hover:bg-success-soft/60",
      )}
    >
      <div className="grid grid-cols-[2.25rem_1fr] gap-x-4 gap-y-3 sm:grid-cols-[2.5rem_1fr_auto]">
        <span
          className={cn(
            "flex size-9 items-center justify-center rounded-full text-sm font-extrabold sm:size-10",
            isBest ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          <span className="sr-only">Rank </span>
          {rank}
        </span>

        <div className="min-w-0">
          <h3 className="font-bold">{showroom.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            {showroom.area}, {showroom.distanceKm} km away
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ConfidenceBadge showroom={showroom} />
            {showroom.highlights.map((highlight) => (
              <Badge key={highlight.label} variant={toneVariant[highlight.tone]}>
                {highlight.label}
              </Badge>
            ))}
          </div>
        </div>

        <div className="col-start-2 sm:col-start-3 sm:row-start-1 sm:text-right">
          <p className="text-2xl font-extrabold leading-none tabular-nums">
            {formatLakhs(showroom.effectivePrice)}
          </p>
          <div
            aria-hidden
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted sm:ml-auto sm:w-36"
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-500",
                isBest ? "bg-success" : "bg-warning",
              )}
              style={{ width: `${String(position)}%` }}
            />
          </div>
          {isBest ? (
            <p className="mt-2 inline-block rounded-full bg-success px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-success-foreground">
              BEST PRICE
            </p>
          ) : (
            <p className="mt-1.5 text-xs font-semibold text-warning">
              +{formatRupees(difference)} vs #1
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
              {contact && <div className="sm:col-span-2">{contact}</div>}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
