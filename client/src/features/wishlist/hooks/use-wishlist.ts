"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { uniqueById } from "@/lib/unique-by-id";
import {
  fairquoteKeys,
  isLiveApi,
  shortlistedQuery,
  wishlist,
  wishlistQuery,
  type FairPriceInput,
} from "@/services/fairquote";

/** The buyer's shortlist, a page at a time, and changing it. */
export function useWishlist() {
  const { sessionId } = useAuth();
  const query = useInfiniteQuery({ ...wishlistQuery(sessionId), enabled: ready(sessionId) });
  return {
    items: uniqueById(query.data?.pages.flatMap((page) => page.items) ?? []),
    loaded: query.data !== undefined,
    failed: query.isError && !query.data,
    retry: () => void query.refetch(),
    more: {
      hasMore: query.hasNextPage,
      loading: query.isFetchingNextPage,
      failed: query.isFetchNextPageError,
      onLoad: () => void query.fetchNextPage(),
    },
    ...useWishlistChanges(),
  };
}

/** Whether this car is on it for this pincode, and changing that. */
export function useShortlisted({ variantId, pincode }: FairPriceInput) {
  const { sessionId } = useAuth();
  const { data } = useQuery({
    ...shortlistedQuery(sessionId, variantId, pincode),
    enabled: ready(sessionId),
  });
  return { listed: Boolean(data), loaded: data !== undefined, ...useWishlistChanges() };
}

const ready = (sessionId: string | null | undefined) => isLiveApi() && Boolean(sessionId);

/** Every change is idempotent, so a retry is safe. */
function useWishlistChanges() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const settled = {
    onSettled: () => queryClient.invalidateQueries({ queryKey: fairquoteKeys.wishlist(sessionId) }),
    onError: (error: Error) => void toast.error(error.message),
  };
  const save = useMutation({
    mutationFn: ({ priceAlerts, ...purchase }: FairPriceInput & { priceAlerts: boolean }) =>
      wishlist().saveToWishlist(purchase, priceAlerts),
    ...settled,
  });
  const remove = useMutation({
    mutationFn: ({ variantId, pincode }: Pick<FairPriceInput, "variantId" | "pincode">) =>
      wishlist().removeFromWishlist(variantId, pincode),
    ...settled,
  });
  return {
    save: save.mutate,
    remove: remove.mutate,
    busy: save.isPending || remove.isPending,
  };
}
