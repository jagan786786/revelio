import { fairquoteKeys } from "../query-keys";
import { listPriceChecks } from "./price-checks.service";
import { queryOptions } from "@tanstack/react-query";

export const priceChecksQuery = (sessionId: string | null | undefined) =>
  queryOptions({ queryKey: fairquoteKeys.priceChecks(sessionId), queryFn: listPriceChecks });
