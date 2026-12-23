"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useReducer } from "react";
import { toast } from "sonner";

import { useAccount } from "@/features/account";
import { scrollBehavior } from "@/lib/motion";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import {
  auditQuote,
  cars,
  isLiveApi,
  quoteTemplateQuery,
  variantsQuery,
} from "@/services/fairquote";
import { initialState, reducer, sameQuestion } from "../lib/quote-check-flow";

/**
 * State and handlers for <QuoteCheckerPage>. The flow itself is the pure state machine in
 * lib/; this hook connects it to the API:
 * - the car list and the starting quote come from the API when it is live (server state,
 *   TanStack Query), replacing the demo template until the buyer starts typing;
 * - "Check my quote" sends the quote for the server's audit (a mutation) and shows the
 *   result with the server's fair amounts.
 */
export function useQuoteChecker() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { saveQuoteCheck } = useQuoteCheck();
  const live = isLiveApi();

  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: live });
  const variants = liveVariants && liveVariants.length > 0 ? liveVariants : cars;

  // Starts from how the buyer said they buy, in their settings.
  const { account } = useAccount();
  const preferred = account?.preferences.buying.ownerType;
  useEffect(() => {
    if (preferred) dispatch({ type: "ownerTypeChanged", ownerType: preferred });
  }, [preferred]);

  const { variantId, ownerType } = state.quote.fair;
  const { data: template } = useQuery({
    ...quoteTemplateQuery(variantId, ownerType),
    enabled: live,
  });
  useEffect(() => {
    if (template) dispatch({ type: "templateLoaded", quote: template });
  }, [template]);

  const audit = useMutation({
    mutationFn: auditQuote,
    onSuccess: (audited) => {
      saveQuoteCheck(audited);
      dispatch({ type: "confirmed", quote: audited });
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
    },
    onError: (error) => toast.error(error.message),
  });

  const handleConfirm = () => audit.mutate(state.quote);

  // With the API live, wait for its fair data before auditing, so the result never mixes
  // live line checks with the demo's fair range.
  const waitingForLiveData = live && !(template && sameQuestion(template, state.quote));

  return {
    state,
    dispatch,
    handleConfirm,
    variants,
    confirming: audit.isPending || waitingForLiveData,
  };
}
