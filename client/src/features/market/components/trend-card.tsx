import type { UseQueryResult } from "@tanstack/react-query";
import { Download, TrendingUp } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/dates";
import type { MarketMetric, MarketTrend } from "@/services/fairquote";
import { METRICS, formatShort } from "../lib/metrics";
import { formatMonth } from "../lib/months";
import { CardState, NotEnough } from "./card-state";
import { TrendChart } from "./trend-chart";
import { TrendTable } from "./trend-table";

/** One figure over the months: what it means, the line, and every number behind it. */
export function TrendCard({
  query,
  metric,
  onDownload,
}: {
  query: UseQueryResult<MarketTrend>;
  metric: MarketMetric;
  onDownload: () => void;
}) {
  const { label, kind, definition } = METRICS[metric];
  return (
    <SectionCard id="trend" icon={TrendingUp} title={label} description={definition}>
      <Badge className="mb-3" variant={kind === "Paid by buyers" ? "success" : "info"}>
        {kind}
      </Badge>
      <CardState query={query}>
        {(trend) => <Trend trend={trend} label={label} onDownload={onDownload} />}
      </CardState>
    </SectionCard>
  );
}

function Trend({
  trend,
  label,
  onDownload,
}: {
  trend: MarketTrend;
  label: string;
  onDownload: () => void;
}) {
  const latest = [...trend.periods].reverse().find((period) => period.value !== null);
  if (!latest || latest.value === null) return <NotEnough minDealers={trend.minDealers} />;
  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-extrabold">{formatShort(latest.value, trend.unit)}</span>
        <span className="text-sm text-muted-foreground">
          in {formatMonth(latest.month)}
          {latest.inProgress && " so far"}, from {latest.dealers} showrooms
        </span>
      </p>
      <TrendChart trend={trend} label={label} />
      <TrendTable trend={trend} label={label} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {trend.asOf && `Updated ${formatMoment(trend.asOf)}. `}
          {!trend.byPurchase && "Over all kinds of buyers and payments. "}
          Past months only: they don’t say what next month will cost.
        </p>
        <Button size="sm" variant="outline" onClick={onDownload}>
          <Download /> Download (CSV)
        </Button>
      </div>
    </div>
  );
}
