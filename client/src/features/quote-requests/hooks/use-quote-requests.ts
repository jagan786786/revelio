"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useRetryKey } from "@/hooks/use-retry-key";
import {
  fairquoteKeys,
  quoteRequestQuery,
  quoteRequests,
  type NewQuoteRequest,
  type QuoteRequest,
  type QuoteSelection,
} from "@/services/fairquote";

/** Everything of the buyer's requests again: also after a refusal, which means that something moved. */
function useRequestsChanged() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.quoteRequests(sessionId) }),
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.myEnquiries(sessionId) }),
    ]);
}

export function useAskShowrooms(onAsked: (request: QuoteRequest) => void) {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const changed = useRequestsChanged();
  const keyFor = useRetryKey();
  return useMutation({
    mutationFn: (request: NewQuoteRequest) =>
      quoteRequests().askShowrooms(request, keyFor(request)),
    onSuccess: (request) => {
      toast.success("Sent. We’ll tell you when a price comes in.");
      queryClient.setQueryData(quoteRequestQuery(sessionId, request.id).queryKey, request);
      onAsked(request);
    },
    onError: (error) => toast.error(error.message),
    onSettled: changed,
  });
}

export function useCancelRequest(id: string) {
  const changed = useRequestsChanged();
  return useMutation({
    mutationFn: () => quoteRequests().cancelQuoteRequest(id),
    onSuccess: () => toast.success("Request cancelled"),
    onError: (error) => toast.error(error.message),
    onSettled: changed,
  });
}

/** Safe to press twice: the API makes one enquiry for a request, whatever arrives. */
export function useChooseOffer(id: string, onChosen: () => void) {
  const changed = useRequestsChanged();
  return useMutation({
    mutationFn: (selection: QuoteSelection) => quoteRequests().chooseQuotation(id, selection),
    onSuccess: () => {
      toast.success("They have your details now");
      onChosen();
    },
    onError: (error) => toast.error(error.message),
    onSettled: changed,
  });
}
