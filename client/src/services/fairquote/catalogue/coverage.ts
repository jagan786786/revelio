import { queryOptions } from "@tanstack/react-query";

import { FairQuoteApiError } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";

/** Where we have prices, and for which cars showrooms have quoted. */
export type Coverage = {
  places: { total: number; examples: { pincode: string; locality: string }[] };
  cars: { variantId: string; name: string; quotes: number }[];
};

/** Asked only when there is nothing to show. */
export const coverageQuery = () =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "coverage"] as const,
    queryFn: () => liveApi.getCoverage(),
  });

const NOT_COVERED = [
  "pincode_not_served",
  "pincode_not_located",
  "price_not_available",
  "rule_not_available",
  "insurance_not_available",
  "variant_not_found",
  "rto_not_known",
];

/** The API works, but we have no verified data for this car or place: trying again won't help. */
export const isNotCovered = (error: unknown): boolean =>
  error instanceof FairQuoteApiError && NOT_COVERED.includes(error.code ?? "");
