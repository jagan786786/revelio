"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { fairquoteKeys, isLiveApi, myPurchasesQuery, purchaseReports } from "@/services/fairquote";

/** What this buyer told us, newest first, a page at a time. */
export function useMyPurchases() {
  const { sessionId } = useAuth();
  const live = isLiveApi();
  const query = useInfiniteQuery({
    ...myPurchasesQuery(sessionId),
    enabled: live && Boolean(sessionId),
  });
  return {
    live,
    reports: query.data?.pages.flatMap((page) => page.reports) ?? null,
    failed: query.isError && !query.data,
    retry: () => void query.refetch(),
    more: {
      hasMore: query.hasNextPage,
      loading: query.isFetchingNextPage,
      failed: query.isFetchNextPageError,
      onLoad: () => void query.fetchNextPage(),
    },
  };
}

/** Taking it back. The market figures are worked out again without it. */
export function useWithdrawPurchase() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => purchaseReports().withdrawPurchase(id),
    onSuccess: () => toast.success("Taken back. It no longer counts."),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: fairquoteKeys.purchaseReports(sessionId) }),
        queryClient.invalidateQueries({ queryKey: fairquoteKeys.market() }),
      ]),
  });
}
