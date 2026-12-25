"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useReducer, useRef } from "react";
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
  type SavedQuote,
} from "@/services/fairquote";
import { initialState, reducer, sameQuestion } from "../lib/quote-check-flow";

/**
 * State and handlers for <QuoteCheckerPage>. The flow itself is the pure state machine in
 * lib/; this hook connects it to the API:
 * - the car list and the starting quote come from the API when it is live (server state,
 *   TanStack Query); until they are here there is nothing to show, never a sample amount;
 * - "Check my quote" sends the quote for the server's audit (a mutation) and shows the
 *   result with the server's fair amounts.
 */
export function useQuoteChecker() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { saveQuoteCheck } = useQuoteCheck();
  const live = isLiveApi();

  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: live });
  const variants = live ? (liveVariants ?? []) : cars;

  // Starts with the purchase they are working on. What loads later (their settings, a check from
  // another device) fills in the rest, field by field: it never undoes one they have chosen.
  const current = usePurchase();
  const chosen = useRef<Partial<FairPriceInput>>({});
  const carry = useEffectEvent(() =>
    dispatch({ type: "purchaseCarried", purchase: { ...current, ...chosen.current } }),
  );
  useEffect(() => carry(), [current]);
  const choose = (fields: Partial<FairPriceInput>) => {
    chosen.current = { ...chosen.current, ...fields };
  };
  const startWith = ({ variantId, ...purchase }: Partial<FairPriceInput>) => {
    // The demo prices only its own cars.
    const known = variantId !== undefined && (live || cars.some((car) => car.id === variantId));
    choose({ ...purchase, ...(known && { variantId }) });
    dispatch({ type: "purchaseCarried", purchase: { ...current, ...chosen.current } });
  };
  const changePurchase = (purchase: Partial<Purchase>) => {
    choose(purchase);
    dispatch({ type: "purchaseChanged", purchase });
  };
  const changeVariant = (variantId: string) => {
    choose({ variantId });
    dispatch({ type: "variantChanged", variantId });
  };

  /** Opens a saved quote to change it. */
  const restore = ({ check }: SavedQuote) => {
    const { variantId, pincode, ownerType, payment } = check.fair;
    choose({ variantId, pincode, ownerType, payment });
    dispatch({ type: "restored", quote: check });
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

  const handleConfirm = () => {
    // From here on it is all theirs: amounts were audited for exactly this purchase.
    choose({ variantId, pincode, ownerType, payment });
    audit.mutate(state.quote);
  };

  // With the API live, the amounts on screen are its own for exactly this purchase, or none.
  const waitingForLiveData = live && !(template && sameQuestion(template, state.quote));

  return {
    state,
    dispatch,
    startWith,
    restore,
    changeVariant,
    changePurchase,
    /** The fair prices for this car and purchase didn't load: why, and trying again. */
    problem: live && templateQuery.isError ? templateQuery.error : null,
    /** The amounts for this purchase aren't here yet. */
    loading: waitingForLiveData,
    retry: () => void templateQuery.refetch(),
    handleConfirm,
    variants,
    confirming: audit.isPending || waitingForLiveData,
  };
}
