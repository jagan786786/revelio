"use client";

import { MapPinOff, RefreshCw } from "lucide-react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { AccuracyCard } from "./components/accuracy-card";
import { InsuranceCard } from "./components/insurance-card";
import { MarketFilters } from "./components/market-filters";
import { TrendCard } from "./components/trend-card";
import { YearsCard } from "./components/years-card";
import { useMarket } from "./hooks/use-market";

/** What showrooms quoted and buyers paid, month by month. */
export function MarketPage() {
  const state = useMarket();
  const { live, city, filters } = state;
  return (
    <>
      <PageHeader
        title="Price trends"
        description="What showrooms quoted and what buyers paid, month by month. A figure shows only when enough different showrooms are behind it."
      />
      {!live && <NeedsLiveApi what="Price trends" />}
      {live && !city && !state.citiesFailed && !state.noCity && (
        <CardSkeleton label="Loading price trends…" rows={6} />
      )}
      {state.citiesFailed && !city && (
        <EmptyState
          icon={RefreshCw}
          title="Price trends didn’t load"
          description="Please try again."
          action={<Button onClick={state.retry}>Try again</Button>}
        />
      )}
      {state.noCity && (
        <EmptyState
          icon={MapPinOff}
          title="No city yet"
          description="Price trends start once we cover a city."
        />
      )}
      {live && city && (
        <div className="space-y-6">
          <MarketFilters state={state} />
          <TrendCard query={state.trend} metric={filters.metric} onDownload={state.download} />
          <YearsCard query={state.years} metric={filters.metric} />
          <div className="grid items-start gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <InsuranceCard query={state.insurance} />
            <AccuracyCard query={state.accuracy} cityName={city.name} />
          </div>
        </div>
      )}
    </>
  );
}
