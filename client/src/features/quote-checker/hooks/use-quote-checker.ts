"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useReducer, useRef } from "react";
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
  type Purchase,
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

  // Starts from how the buyer said they buy, in their settings. Settings that load after they
  // have already chosen here don't undo that choice.
  const { account } = useAccount();
  const preferred = account?.preferences.buying;
  const hasChosen = useRef(false);
  useEffect(() => {
    if (!preferred || hasChosen.current) return;
    const { pincode, ownerType, payment } = preferred;
    dispatch({ type: "purchaseChanged", purchase: { pincode, ownerType, payment } });
  }, [preferred]);
  const changePurchase = (purchase: Partial<Purchase>) => {
    hasChosen.current = true;
    dispatch({ type: "purchaseChanged", purchase });
  };

  const { variantId, pincode, ownerType, payment } = state.quote.fair;
  const templateQuery = useQuery({
    ...quoteTemplateQuery({ variantId, pincode, ownerType, payment }),
    enabled: live,
  });
  const template = templateQuery.data;
  useEffect(() => {
    if (template) dispatch({ type: "templateLoaded", quote: template });
  }, [template]);

  // What is on screen now, for an answer that arrives later.
  const onScreen = useRef(state.quote);
  useEffect(() => {
    onScreen.current = state.quote;
  }, [state.quote]);

  const audit = useMutation({
    mutationFn: auditQuote,
    onSuccess: (audited, submitted) => {
      // Neither shown nor saved: the negotiation pack must not use an answer to an old quote.
      if (onScreen.current !== submitted) {
        toast.info("You changed the quote while we checked it. Check it again.");
        return;
      }
      saveQuoteCheck(audited);
      dispatch({ type: "confirmed", quote: audited, submitted });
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
    changePurchase,
    /** The fair prices for this car and purchase didn't load: why, and trying again. */
    problem: live && templateQuery.isError ? templateQuery.error.message : null,
    retry: () => void templateQuery.refetch(),
    handleConfirm,
    variants,
    confirming: audit.isPending || waitingForLiveData,
  };
}
