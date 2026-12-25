import { queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { savedQuotes } from "../saved-quotes/saved-quotes.service";
import type { QuotePick } from "./quote-comparison.types";

/** Under the saved quotes' key: removing or changing one asks again. */
export const quoteComparisonQuery = (session: string | null | undefined, picks: QuotePick[]) =>
  queryOptions({
    queryKey: [...fairquoteKeys.savedQuotes(session), "compare", picks] as const,
    queryFn: () => savedQuotes().compareQuotes(picks),
    retry: false,
  });
