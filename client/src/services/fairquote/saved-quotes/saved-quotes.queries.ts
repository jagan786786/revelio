import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { fairquoteKeys } from "../query-keys";
import { savedQuotes } from "./saved-quotes.service";

type Session = string | null | undefined;

export const savedQuotesQuery = (session: Session) =>
  infiniteQueryOptions({
    queryKey: [...fairquoteKeys.savedQuotes(session), "list"] as const,
    queryFn: ({ pageParam }) => savedQuotes().listSavedQuotes(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextAfter,
  });

export const savedQuoteQuery = (session: Session, id: string, version: number | null) =>
  queryOptions({
    queryKey: [...fairquoteKeys.savedQuotes(session), "one", id, version] as const,
    queryFn: () => savedQuotes().getSavedQuote(id, version),
    retry: false,
  });
