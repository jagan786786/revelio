import { fairquoteKeys } from "../query-keys";
import { getRulesInForce } from "./pricing.service";
import { queryOptions } from "@tanstack/react-query";

/** The tax rules prices are worked out from today. Always asked for again: they can change. */
export const rulesInForceQuery = (stateCode: string) =>
  queryOptions({
    queryKey: [...fairquoteKeys.all, "rules", stateCode] as const,
    queryFn: () => getRulesInForce(stateCode),
  });
