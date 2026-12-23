"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { toast } from "sonner";

import { usePurchase } from "@/features/purchase";
import { scrollBehavior } from "@/lib/motion";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import {
  auditQuote,
  cars,
  isLiveApi,
  quoteTemplateQuery,
  variantsQuery,
  type FairPriceInput,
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

  // Starts with the purchase the link names, or else the one they are working on. Anything that
  // loads after they have chosen for themselves doesn't undo it.
  const current = usePurchase();
  const hasChosen = useRef(false);
  useEffect(() => {
    if (!hasChosen.current) dispatch({ type: "purchaseCarried", purchase: current });
  }, [current]);
  const startWith = useCallback(
    (fromLink: Partial<FairPriceInput>) => {
      // The demo prices only its own cars.
      const { variantId = current.variantId } = fromLink;
      const known = live || cars.some((car) => car.id === variantId);
      const purchase = {
        ...current,
        ...fromLink,
        variantId: known ? variantId : current.variantId,
      };
      hasChosen.current = true;
      dispatch({ type: "purchaseCarried", purchase });
    },
    [current, live],
  );
  const changePurchase = (purchase: Partial<Purchase>) => {
    hasChosen.current = true;
    dispatch({ type: "purchaseChanged", purchase });
  };
  const changeVariant = (variantId: string) => {
    hasChosen.current = true;
    dispatch({ type: "variantChanged", variantId });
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
    startWith,
    changeVariant,
    changePurchase,
    /** The fair prices for this car and purchase didn't load: why, and trying again. */
    problem: live && templateQuery.isError ? templateQuery.error.message : null,
    retry: () => void templateQuery.refetch(),
    handleConfirm,
    variants,
    confirming: audit.isPending || waitingForLiveData,
  };
}
