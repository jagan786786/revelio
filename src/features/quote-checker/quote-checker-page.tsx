"use client";

import { useReducer } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { scrollBehavior } from "@/lib/motion";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getQuoteForVariant, type QuoteCheck } from "@/services/fairquote";
import { QuoteResult } from "./components/quote-result";
import { QuoteEntry } from "./components/quote-entry";

type State = { stage: "entry"; quote: QuoteCheck } | { stage: "result"; quote: QuoteCheck };

type Action =
  | { type: "variantChanged"; variantId: string }
  | { type: "amountChanged"; lineId: string; amount: number }
  | { type: "confirmed" }
  | { type: "edit" };

const initialState: State = { stage: "entry", quote: getQuoteForVariant() };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "variantChanged":
      // A different car has different charges, so start from that car's typical quote.
      return { stage: "entry", quote: getQuoteForVariant(action.variantId) };
    case "amountChanged":
      if (state.stage !== "entry") return state;
      return {
        ...state,
        quote: {
          ...state.quote,
          lines: state.quote.lines.map((line) =>
            line.id === action.lineId ? { ...line, dealerAmount: action.amount } : line,
          ),
        },
      };
    case "confirmed":
      return { stage: "result", quote: state.quote };
    case "edit":
      return { stage: "entry", quote: state.quote };
  }
}

const copy = {
  entry: {
    title: "Let’s check what they quoted.",
    description:
      "Enter the amounts from your dealer’s quote and see every line next to a fair Hyderabad estimate.",
  },
  result: {
    title: "Here’s where you have room to negotiate.",
    description:
      "Every flagged charge comes with a plain-language reason and a calm way to ask about it.",
  },
} as const;

export function QuoteCheckerPage() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const { saveQuoteCheck } = useQuoteCheck();

  const handleConfirm = () => {
    saveQuoteCheck(state.quote);
    dispatch({ type: "confirmed" });
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  return (
    <>
      <PageHeader {...copy[state.stage]} />
      {state.stage === "entry" && (
        <QuoteEntry
          quote={state.quote}
          onVariantChange={(variantId) => dispatch({ type: "variantChanged", variantId })}
          onAmountChange={(lineId, amount) => dispatch({ type: "amountChanged", lineId, amount })}
          onConfirm={handleConfirm}
        />
      )}
      {state.stage === "result" && (
        <QuoteResult quote={state.quote} onEdit={() => dispatch({ type: "edit" })} />
      )}
    </>
  );
}
