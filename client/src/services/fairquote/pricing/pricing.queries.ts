import { needsApi } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { getRulesInForce } from "./pricing.service";
import { liveApi } from "../session";
import type { Purchase } from "./pricing.types";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

/** The tax rules prices are worked out from today. Always asked for again: they can change. */
export const rulesInForceQuery = (stateCode: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "rules", stateCode] as const,
    queryFn: () => getRulesInForce(stateCode),
  });

/** Cars within a budget (rupees). Only the live API knows every car's price. */
export const budgetQuery = (budget: number, purchase: Purchase) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "budget", budget, purchase] as const,
    queryFn: () => {
      if (!liveApi) throw needsApi("look up cars by budget");
      return liveApi.matchBudget(budget, purchase);
    },
    placeholderData: keepPreviousData,
  });
