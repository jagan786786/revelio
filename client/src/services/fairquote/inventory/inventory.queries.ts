import { queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { inventory } from "./inventory.service";

export const stockQuery = (session: string | null | undefined, branchId: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.dealer(session), "stock", branchId] as const,
    queryFn: () => inventory().listStock(branchId),
  });
