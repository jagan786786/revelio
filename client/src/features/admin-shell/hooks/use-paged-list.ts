"use client";

import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryOptions,
} from "@tanstack/react-query";

import type { Page } from "@/services/fairquote";

/** A list read a page at a time, ready for a view (see <LoadMore> and <ListState>). */
export type PagedList<T> = {
  items: T[];
  loading: boolean;
  failed: boolean;
  more: { hasMore: boolean; loading: boolean; failed: boolean; onLoad: () => void };
};

export function usePagedList<T, Id extends string | number>(
  options: UseInfiniteQueryOptions<
    Page<T, Id>,
    Error,
    InfiniteData<Page<T, Id>, unknown>,
    readonly unknown[],
    Id | null
  >,
): PagedList<T> {
  const query = useInfiniteQuery(options);
  return {
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    loading: query.isPending && query.fetchStatus !== "idle",
    // A failed "load more" keeps the pages already on screen.
    failed: query.isError && !query.data,
    more: {
      hasMore: query.hasNextPage,
      loading: query.isFetchingNextPage,
      failed: query.isFetchNextPageError,
      onLoad: () => void query.fetchNextPage(),
    },
  };
}
