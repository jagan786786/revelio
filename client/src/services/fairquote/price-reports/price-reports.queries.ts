import { infiniteQueryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { priceReports } from "./price-reports.service";

export const myReportsQuery = (session: string | null | undefined) =>
  infiniteQueryOptions({
    queryKey: fairquoteKeys.priceReports(session),
    queryFn: ({ pageParam }) => priceReports().listMyReports(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextAfter,
  });
