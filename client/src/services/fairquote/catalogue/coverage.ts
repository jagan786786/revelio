import { queryOptions } from "@tanstack/react-query";

import { FairQuoteApiError } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";

/** Where we have prices, and for which cars showrooms have quoted. */
export type Coverage = {
  places: { total: number; examples: { pincode: string; locality: string }[] };
  cars: { variantId: string; name: string; quotes: number }[];
};

/** Asked only when there is nothing to show: null in the demo, which covers what it shows. */
export const coverageQuery = () =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "coverage"] as const,
    queryFn: (): Promise<Coverage | null> => liveApi?.getCoverage() ?? Promise.resolve(null),
  });

const NOT_COVERED = [
  "pincode_not_served",
  "pincode_not_located",
  "price_not_available",
  "rule_not_available",
  "insurance_not_available",
  "variant_not_found",
];

/** The API works, but we have no verified data for this car or place: trying again won't help. */
export const isNotCovered = (error: unknown): boolean =>
  error instanceof FairQuoteApiError && NOT_COVERED.includes(error.code ?? "");

/** The pincode we cover closest to a point; null when we cover none near it. */
export function findNearestPincode(point: { latitude: number; longitude: number }) {
  return liveApi ? liveApi.findNearestPincode(point) : Promise.resolve(null);
}
