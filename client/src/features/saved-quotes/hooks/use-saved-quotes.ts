"use client";

import { useAuth } from "@clerk/nextjs";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  fairquoteKeys,
  isLiveApi,
  savedQuoteQuery,
  savedQuotes,
  savedQuotesQuery,
  type QuoteCheck,
  type QuoteDetails,
  type SavedQuote,
} from "@/services/fairquote";
import { useRetryKey } from "@/hooks/use-retry-key";

/** The buyer's list, a page at a time. */
export function useSavedQuotes() {
  const { sessionId } = useAuth();
  const query = useInfiniteQuery({ ...savedQuotesQuery(sessionId), enabled: ready(sessionId) });
  return {
    quotes: query.data?.pages.flatMap((page) => page.quotes) ?? [],
    loading: query.isPending,
    failed: query.isError && !query.data,
    retry: () => void query.refetch(),
    more: {
      hasMore: query.hasNextPage,
      loading: query.isFetchingNextPage,
      failed: query.isFetchNextPageError,
      onLoad: () => void query.fetchNextPage(),
    },
  };
}

/** One of them, at a version (null = the current one). Nothing is asked for without an id. */
export function useSavedQuote(id: string | null, version: number | null = null) {
  const { sessionId } = useAuth();
  const enabled = id !== null && ready(sessionId);
  return useQuery({ ...savedQuoteQuery(sessionId, id ?? "", version), enabled });
}

/** Saves a new quote, or the next version of `revising`. */
export function useSaveQuote(revising: SavedQuote | undefined, onSaved: (q: SavedQuote) => void) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const changed = useQuotesChanged();
  const keyFor = useRetryKey();
  return useMutation({
    mutationFn: ({ check, details }: { check: QuoteCheck; details: QuoteDetails }) =>
      revising
        ? savedQuotes().reviseQuote(revising.id, revising.currentVersion, check, details)
        : savedQuotes().saveQuote(check, details, keyFor([check.fair, check.lines, details])),
    onSuccess: async (saved) => {
      toast.success(revising ? `Saved as version ${String(saved.version)}` : "Quote saved");
      queryClient.setQueryData(savedQuoteQuery(sessionId, saved.id, null).queryKey, saved);
      // First, so that the version we just made isn't taken for one from another device.
      onSaved(saved);
      await changed();
    },
    // Also after a refusal: another device may have changed it.
    onError: (error) => {
      toast.error(error.message);
      void changed();
    },
  });
}

export function useRemoveQuote(onRemoved: () => void) {
  const changed = useQuotesChanged();
  return useMutation({
    mutationFn: (id: string) => savedQuotes().removeSavedQuote(id),
    onSuccess: async (_, id) => {
      toast.success("Quote removed");
      onRemoved();
      await changed(id);
    },
    onError: (error) => toast.error(error.message),
  });
}

const ready = (sessionId: string | null | undefined) => isLiveApi() && Boolean(sessionId);

function useQuotesChanged() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  /** Asks for everything again except `gone`, which would only be "not found". */
  return (gone?: string) =>
    queryClient.invalidateQueries({
      queryKey: fairquoteKeys.savedQuotes(sessionId),
      predicate: ({ queryKey }) => gone === undefined || !queryKey.includes(gone),
    });
}
