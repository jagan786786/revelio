"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  fairquoteKeys,
  isLiveApi,
  wishlist,
  wishlistQuery,
  type FairPriceInput,
} from "@/services/fairquote";

/** The buyer's shortlist, and changing it. Every change is idempotent, so a retry is safe. */
export function useWishlist() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...wishlistQuery(sessionId),
    enabled: isLiveApi() && Boolean(sessionId),
  });
  const again = () =>
    queryClient.invalidateQueries({ queryKey: fairquoteKeys.wishlist(sessionId) });
  const settled = {
    onSettled: again,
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
    items: query.data ?? [],
    loaded: query.data !== undefined,
    failed: query.isError,
    retry: () => void query.refetch(),
    save: save.mutate,
    remove: remove.mutate,
    busy: save.isPending || remove.isPending,
  };
}
