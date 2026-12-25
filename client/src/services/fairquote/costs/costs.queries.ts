import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { needsApi } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { liveApi } from "../session";
import type { CostsQuestion, LoanInput } from "./costs.types";

const api = () => {
  if (!liveApi) throw needsApi("work out costs");
  return liveApi;
};
// The same question always has the same answer.
const pure = { staleTime: Infinity, retry: false } as const;

const loanQuery = (input: LoanInput) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "loan", input] as const,
    queryFn: () => api().estimateLoan(input),
    ...pure,
  });

/**
 * The loan, and the five years with that very loan's interest: one question with one answer, so the
 * two on screen always belong together. The last answer stays, as a whole, until the next is here.
 */
export const costsQuery = ({ loan, running }: CostsQuestion) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "costs", loan, running] as const,
    queryFn: async ({ client }) => {
      // Kept by itself: another mileage doesn't change the loan.
      const estimate = await client.fetchQuery(loanQuery(loan));
      const loanInterest = estimate.within.interest;
      return { loan: estimate, cost: await api().estimateOwnership({ ...running, loanInterest }) };
    },
    placeholderData: keepPreviousData,
    ...pure,
  });
