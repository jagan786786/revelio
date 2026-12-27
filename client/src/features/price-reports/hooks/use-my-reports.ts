"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery } from "@tanstack/react-query";

import { myReportsQuery } from "@/services/fairquote";

/** What this buyer reported, newest first, a page at a time. */
export function useMyReports() {
  const { sessionId } = useAuth();
  const query = useInfiniteQuery({
    ...myReportsQuery(sessionId),
    enabled: Boolean(sessionId),
  });
  return {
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
