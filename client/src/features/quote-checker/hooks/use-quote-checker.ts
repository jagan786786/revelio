"use client";

import { useReducer } from "react";

import { scrollBehavior } from "@/lib/motion";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { initialState, reducer } from "../lib/quote-check-flow";

/** State and handlers for <QuoteCheckerPage>. The component only renders what this returns. */
export function useQuoteChecker() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { saveQuoteCheck } = useQuoteCheck();

  const handleConfirm = () => {
    saveQuoteCheck(state.quote);
    dispatch({ type: "confirmed" });
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  return { state, dispatch, handleConfirm };
}
