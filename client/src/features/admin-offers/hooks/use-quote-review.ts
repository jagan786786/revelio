"use client";

import { useQuery } from "@tanstack/react-query";

import { useAdminMutation } from "@/features/admin-shell";
import {
  adminKeys,
  adminTools,
  quoteReviewsQuery,
  type QuoteDecision,
  type QuoteRecord,
} from "@/services/fairquote";

/**
 * Deciding on one quote. The decision is for the version on this screen: if someone decided or
 * corrected it meanwhile, the API refuses, says so, and the list is read again.
 */
export function useQuoteReview(quote: QuoteRecord, onDone: () => void) {
  const reviews = useQuery(quoteReviewsQuery(quote.id));
  const save = useAdminMutation(
    (decision: QuoteDecision) => adminTools().reviewQuote(quote.id, quote.version, decision),
    {
      success: (_, { decision }) =>
        decision === "approved"
          ? "Approved. Buyers can see it from its start date."
          : "Rejected. Buyers don’t see it.",
      changes: [adminKeys.quotes],
      onSuccess: onDone,
    },
  );
  return {
    reviews: reviews.data ?? [],
    loading: reviews.isPending,
    failed: reviews.isError,
    decide: save.mutate,
    saving: save.isPending,
  };
}
