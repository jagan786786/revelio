import type { FairPriceInput } from "../pricing/pricing.types";
import { fairquoteKeys } from "../query-keys";
import { getQuoteTemplate } from "./quote-audit.service";
import { queryOptions } from "@tanstack/react-query";

/** The starting quote for a car (live fair prices when the API is configured). */
export const quoteTemplateQuery = (input: FairPriceInput) =>
  queryOptions({
    queryKey: fairquoteKeys.quoteTemplate(input),
    queryFn: () => getQuoteTemplate(input),
    staleTime: 5 * 60_000,
  });
