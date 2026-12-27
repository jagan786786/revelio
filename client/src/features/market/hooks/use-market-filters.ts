"use client";

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { usePurchase, usePurchaseParams } from "@/features/purchase";
import { MARKET_METRICS } from "@/services/fairquote";
import { RANGES } from "../lib/metrics";

/** Everything the figures depend on is in the address, so a shared link shows the same ones. */
export function useMarketFilters() {
  const working = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const [{ city, metric, months }, setFilters] = useQueryStates(
    {
      city: parseAsString,
      metric: parseAsStringLiteral(MARKET_METRICS).withDefault("payable"),
      months: parseAsStringLiteral(RANGES).withDefault("12"),
    },
    { history: "replace", scroll: false, startTransition },
  );
  return {
    purchase: { ...working, ...fromAddress },
    setPurchase,
    city,
    metric,
    months,
    setFilters: (change: Parameters<typeof setFilters>[0]) => void setFilters(change),
  };
}
