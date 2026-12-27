import { queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { market } from "./market.service";
import type { TrendParams } from "./market.types";

export const marketCitiesQuery = () =>
  queryOptions({
    queryKey: [...fairquoteKeys.market(), "cities"] as const,
    queryFn: () => market().listMarketCities(),
  });

/** Every filter is in the key: one buyer's kind of price never stands in for another's. */
export const marketTrendQuery = (params: TrendParams) =>
  queryOptions({
    queryKey: [...fairquoteKeys.market(), "trend", params] as const,
    queryFn: () => market().getMarketTrend(params),
  });

export const insuranceComparisonQuery = (city: string, variantId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.market(), "insurance", city, variantId] as const,
    queryFn: () => market().getInsuranceComparison(city, variantId),
  });

export const dealerAccuracyQuery = (city: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.market(), "dealer-accuracy", city] as const,
    queryFn: () => market().getDealerAccuracy(city),
  });
