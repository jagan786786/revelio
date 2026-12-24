import type { FairPriceInput } from "../pricing/pricing.types";
import { fairquoteKeys } from "../query-keys";
import { getOfferStatus, getShowroomComparison } from "./showrooms.service";
import { queryOptions } from "@tanstack/react-query";

/** What is bought, by whom and where from, and how far to look. */
export type ComparisonParams = FairPriceInput & { radiusKm: number };

/** Showrooms near the buyer, ranked, for one car and radius. */
export const showroomComparisonQuery = (params: ComparisonParams) =>
  queryOptions({
    queryKey: fairquoteKeys.comparison(params),
    queryFn: () => getShowroomComparison(params),
  });

/** The quote named in an alert's link, asked for when the list doesn't have it. */
export const offerStatusQuery = (offerId: number) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "offer-status", offerId] as const,
    queryFn: () => getOfferStatus(offerId),
  });
