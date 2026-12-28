import { fairquoteKeys } from "../query-keys";
import { getRulesInForce } from "./pricing.service";
import { liveApi } from "../session";
import type { FairPriceInput, Purchase } from "./pricing.types";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

/** The tax rules prices are worked out from today. Always asked for again: they can change. */
export const rulesInForceQuery = (stateCode: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "rules", stateCode] as const,
    queryFn: () => getRulesInForce(stateCode),
  });

/** The fair price of one car, charge by charge. */
export const fairPriceQuery = (input: FairPriceInput) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "fair-price", input] as const,
    queryFn: () => liveApi.getFairPrice(input),
    enabled: input.variantId !== "" && input.pincode !== "",
  });

/** Cars within a budget (rupees). */
export const budgetQuery = (budget: number, purchase: Purchase) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "budget", budget, purchase] as const,
    queryFn: () => {
      return liveApi.matchBudget(budget, purchase);
    },
    placeholderData: keepPreviousData,
  });
