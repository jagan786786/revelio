"use client";

import { useQuery } from "@tanstack/react-query";

import {
  dealerAccuracyQuery,
  insuranceComparisonQuery,
  isLiveApi,
  marketCitiesQuery,
  marketTrendQuery,
  variantsQuery,
  type TrendParams,
} from "@/services/fairquote";
import { downloadText } from "@/lib/download";
import { lastMonths } from "../lib/months";
import { trendCsv } from "../lib/trend-csv";
import { useMarketFilters } from "./use-market-filters";

/** Reads what the market page shows. */
export function useMarket() {
  const live = isLiveApi();
  const filters = useMarketFilters();
  const cities = useQuery({ ...marketCitiesQuery(), enabled: live });
  const variants = useQuery({ ...variantsQuery(), enabled: live });

  // A city we don't cover (an old link) counts as none chosen.
  const city = cities.data?.find((one) => one.id === filters.city) ?? cities.data?.[0] ?? null;
  const car = variants.data?.find((one) => one.id === filters.purchase.variantId) ?? null;
  const about = {
    city: city?.id ?? "",
    variantId: filters.purchase.variantId,
    ownerType: filters.purchase.ownerType,
    payment: filters.purchase.payment,
    metric: filters.metric,
  };
  const params: TrendParams = { ...about, ...lastMonths(Number(filters.months)) };
  const enabled = live && city !== null;
  const trend = useQuery({ ...marketTrendQuery(params), enabled });
  const years = useQuery({ ...marketTrendQuery({ ...about, ...lastMonths(36) }), enabled });
  const insurance = useQuery({
    ...insuranceComparisonQuery(about.city, about.variantId),
    enabled,
  });
  const accuracy = useQuery({ ...dealerAccuracyQuery(about.city), enabled });

  return {
    live,
    filters,
    cities: cities.data ?? [],
    citiesFailed: cities.isError,
    noCity: cities.isSuccess && city === null,
    variants: variants.data ?? [],
    city,
    trend,
    years,
    insurance,
    accuracy,
    retry: () => void cities.refetch(),
    download: () => {
      if (!trend.data || !city) return;
      const names = { car: car?.name ?? about.variantId, city: city.name };
      downloadText(
        trendCsv(trend.data, params, names),
        `fairquote-${about.metric}-${about.variantId}-${params.from}-to-${params.to}.csv`,
      );
    },
  };
}
export type MarketState = ReturnType<typeof useMarket>;
