import type { FairPriceInput } from "../pricing/pricing.types";
import { fairquoteKeys } from "../query-keys";
import { getShowroomComparison } from "./showrooms.service";
import { queryOptions } from "@tanstack/react-query";

/** What is bought, by whom and where from, and how far to look. */
export type ComparisonParams = FairPriceInput & { radiusKm: number };

/** Showrooms near the buyer, ranked, for one car and radius. */
export const showroomComparisonQuery = (params: ComparisonParams) =>
  queryOptions({
    queryKey: fairquoteKeys.comparison(params),
    queryFn: () => getShowroomComparison(params),
  });
