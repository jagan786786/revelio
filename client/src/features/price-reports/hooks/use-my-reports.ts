"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery } from "@tanstack/react-query";

import { isLiveApi, myReportsQuery } from "@/services/fairquote";

/** What this buyer reported, newest first, a page at a time. */
export function useMyReports() {
  const { sessionId } = useAuth();
  const live = isLiveApi();
  const query = useInfiniteQuery({
    ...myReportsQuery(sessionId),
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
