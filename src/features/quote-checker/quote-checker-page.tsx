"use client";

import { useReducer } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { scrollBehavior } from "@/lib/motion";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote, uploadQuote, type QuoteCheck } from "@/services/fairquote";
import { QuoteResult } from "./components/quote-result";
import { QuoteReview } from "./components/quote-review";
import { QuoteUpload } from "./components/quote-upload";

type State =
  | { stage: "upload"; processing: boolean }
  | { stage: "review"; quote: QuoteCheck }
  | { stage: "result"; quote: QuoteCheck };

type Action =
  | { type: "processing" }
  | { type: "failed" }
  | { type: "loaded"; quote: QuoteCheck }
  | { type: "amountChanged"; lineId: string; amount: number }
  | { type: "confirmed" }
  | { type: "reset" };

const initialState: State = { stage: "upload", processing: false };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "processing":
      return { stage: "upload", processing: true };
    case "failed":
    case "reset":
      return initialState;
    case "loaded":
      return { stage: "review", quote: action.quote };
    case "amountChanged":
      if (state.stage !== "review") return state;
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
      return state.stage === "review" ? { stage: "result", quote: state.quote } : state;
  }
}

const copy = {
  upload: {
    title: "Let’s check what they quoted.",
    description: "Upload a showroom proforma and see every line next to a fair Hyderabad estimate.",
  },
  review: {
    title: "Check the numbers before we compare.",
    description: "We read these from your file. Fix anything that doesn’t match the paper.",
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

  const handleFile = async (file: File) => {
    dispatch({ type: "processing" });
    try {
      dispatch({ type: "loaded", quote: await uploadQuote(file) });
    } catch {
      dispatch({ type: "failed" });
      toast.error("We couldn’t read this file. Try a clearer photo or a PDF.");
    }
  };

  const handleConfirm = () => {
    if (state.stage !== "review") return;
    saveQuoteCheck(state.quote);
    dispatch({ type: "confirmed" });
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  return (
    <>
      <PageHeader {...copy[state.stage]} />
      {state.stage === "upload" && (
        <QuoteUpload
          processing={state.processing}
          onFile={handleFile}
          onUseSample={() => dispatch({ type: "loaded", quote: getSampleQuote() })}
        />
      )}
      {state.stage === "review" && (
        <QuoteReview
          quote={state.quote}
          onAmountChange={(lineId, amount) => dispatch({ type: "amountChanged", lineId, amount })}
          onBack={() => dispatch({ type: "reset" })}
          onConfirm={handleConfirm}
        />
      )}
      {state.stage === "result" && (
        <QuoteResult quote={state.quote} onReset={() => dispatch({ type: "reset" })} />
      )}
    </>
  );
}
