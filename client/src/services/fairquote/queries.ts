/**
 * Server state, the TanStack Query way: one key factory and one `queryOptions` per read.
 * Components call `useQuery(showroomComparisonQuery(params))`; the cache handles loading,
 * de-duplication, stale responses and retries, so no screen hand-writes that with useEffect.
 */
import { queryOptions } from "@tanstack/react-query";

import { getApiMe, getShowroomComparison, listVariants } from "./fairquote.service";

export const fairquoteKeys = {
  all: ["fairquote"] as const,
  variants: () => [...fairquoteKeys.all, "variants"] as const,
  comparison: (params: { variantId: string; radiusKm: number }) =>
    [...fairquoteKeys.all, "comparison", params] as const,
  me: () => [...fairquoteKeys.all, "me"] as const,
};

/** Cars we can price. Changes on deploy, so keep it for the session. */
export const variantsQuery = () =>
  queryOptions({ queryKey: fairquoteKeys.variants(), queryFn: listVariants, staleTime: Infinity });

/** Showrooms near the buyer, ranked, for one car and radius. */
export const showroomComparisonQuery = (params: { variantId: string; radiusKm: number }) =>
  queryOptions({
    queryKey: fairquoteKeys.comparison(params),
    queryFn: () => getShowroomComparison(params),
  });

/** Who the API thinks we are: proves the session works end to end. Never retried. */
export const apiMeQuery = () =>
  queryOptions({ queryKey: fairquoteKeys.me(), queryFn: getApiMe, retry: false });
