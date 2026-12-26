import { infiniteQueryOptions } from "@tanstack/react-query";
import type { Page } from "../admin/admin.types";

/** Pages of a list that asks for what comes after the last id it has. */
export const paged = <T, Id extends string | number>(
  queryKey: readonly unknown[],
  load: (after: Id | null) => Promise<Page<T, Id>>,
) =>
  infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam as Id | null),
    initialPageParam: null as Id | null,
    getNextPageParam: (page) => page.nextAfter,
  });
