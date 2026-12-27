import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { purchaseReports } from "./purchase-reports.service";

type Session = string | null | undefined;

export const myPurchasesQuery = (session: Session) =>
  infiniteQueryOptions({
    queryKey: [...fairquoteKeys.purchaseReports(session), "list"] as const,
    queryFn: ({ pageParam }) => purchaseReports().listMyPurchases(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextAfter,
  });

/** Open showrooms that sell this car. */
export const purchaseShowroomsQuery = (session: Session, variantId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.purchaseReports(session), "showrooms", variantId] as const,
    queryFn: () => purchaseReports().listPurchaseShowrooms(variantId),
  });
