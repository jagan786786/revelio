"use client";

import { ChevronDown, MapPin, Sparkles } from "lucide-react";

import { SourceNote } from "@/components/shared/source-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLakhs, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Showroom } from "@/services/fairquote";
import { ConfidenceBadge } from "./confidence-badge";

const toneVariant = { positive: "success", negative: "warning", neutral: "muted" } as const;

type ShowroomCardProps = {
  showroom: Showroom;
  bestPrice: number;
  expanded: boolean;
  onToggle: () => void;
};

export function ShowroomCard({ showroom, bestPrice, expanded, onToggle }: ShowroomCardProps) {
  const difference = showroom.effectivePrice - bestPrice;
  const isBest = difference === 0;
  const provenance =
    showroom.confidence === "verified"
      ? `Verified proforma · ${showroom.verifiedDaysAgo} days ago`
      : "Estimated from recent dealer patterns";

  return (
    <article
      id={`showroom-${showroom.id}`}
      className={cn(
        "rounded-xl border bg-card p-5 transition-colors",
        isBest && "border-success/50 ring-1 ring-success/20",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {isBest && (
              <Badge variant="success">
                <Sparkles aria-hidden />
                Best price nearby
              </Badge>
            )}
            <ConfidenceBadge showroom={showroom} />
          </div>
          <h3 className="mt-2 text-base font-bold">{showroom.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            {showroom.area} · {showroom.distanceKm} km away
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-2xl font-bold tabular-nums tracking-tight">
            {formatLakhs(showroom.effectivePrice)}
          </p>
          <p
            className={cn(
              "mt-0.5 text-xs font-medium",
              isBest ? "text-success" : "text-warning-foreground",
            )}
          >
            {isBest ? "Lowest on-road price" : `+${formatRupees(difference)} vs best`}
          </p>
          <SourceNote className="sm:justify-end">{provenance}</SourceNote>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {showroom.highlights.map((highlight) => (
          <Badge key={highlight.label} variant={toneVariant[highlight.tone]}>
            {highlight.label}
          </Badge>
        ))}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="mt-3 -ml-2 text-primary"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {expanded ? "Hide price details" : "View price details"}
        <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
      </Button>

      {expanded && (
        <div className="mt-2 grid gap-4 rounded-lg bg-muted/60 p-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Effective on-road price
            </p>
            <p className="mt-2 text-lg font-bold tabular-nums">
              {formatRupees(showroom.effectivePrice)}
            </p>
            <SourceNote>{provenance}</SourceNote>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recent price history
            </p>
            <dl className="mt-2 space-y-1.5">
              {showroom.history.map((point) => (
                <div key={point.label} className="flex justify-between gap-3 text-xs">
                  <dt className="text-muted-foreground">{point.label}</dt>
                  <dd className="font-semibold tabular-nums">{formatRupees(point.amount)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </article>
  );
}
