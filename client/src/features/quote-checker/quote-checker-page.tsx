"use client";

import { PageHeader } from "@/components/shared/page-header";
import { QuoteResult } from "./components/quote-result";
import { QuoteEntry } from "./components/quote-entry";
import { useQuoteChecker } from "./hooks/use-quote-checker";

const copy = {
  entry: {
    title: "Quote audit",
    description:
      "Step 1 of 2 · Copy in the amounts from your dealer’s proforma. Lines above fair turn red as you type.",
  },
  result: {
    title: "Your quote, audited",
    description:
      "Step 2 of 2 · Every charge next to its fair amount, with a reason and a calm way to ask about it.",
  },
} as const;

export function QuoteCheckerPage() {
  const { state, dispatch, changePurchase, problem, retry, handleConfirm, variants, confirming } =
    useQuoteChecker();
  return (
    <>
      <PageHeader {...copy[state.stage]} />
      {state.stage === "entry" && (
        <QuoteEntry
          quote={state.quote}
          variants={variants}
          confirming={confirming}
          onVariantChange={(variantId) => dispatch({ type: "variantChanged", variantId })}
          onPurchaseChange={changePurchase}
          problem={problem}
          onRetry={retry}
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
