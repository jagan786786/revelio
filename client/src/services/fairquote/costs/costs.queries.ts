import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { needsApi } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";
import type { LoanInput, OwnershipInput } from "./costs.types";

const api = () => {
  if (!liveApi) throw needsApi("work out costs");
  return liveApi;
};
// The same question always has the same answer. The last answer stays on screen, dimmed, until the
// next one is here.
const pure = { staleTime: Infinity, placeholderData: keepPreviousData, retry: false } as const;

export const loanQuery = (input: LoanInput) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "loan", input] as const,
    queryFn: () => api().estimateLoan(input),
    ...pure,
  });
export const ownershipQuery = (input: OwnershipInput) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "ownership", input] as const,
    queryFn: () => api().estimateOwnership(input),
    ...pure,
  });
