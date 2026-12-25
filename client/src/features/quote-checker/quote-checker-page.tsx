"use client";

import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";

import { SaveQuote, savedQuoteHref } from "@/features/saved-quotes";
import type { SavedQuote } from "@/services/fairquote";
import { PageHeader } from "@/components/shared/page-header";
import { RestoreSavedQuote } from "./components/restore-saved-quote";
import { PurchaseFromLink } from "./components/purchase-from-link";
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
  const checker = useQuoteChecker();
  const router = useRouter();
  /** The saved quote they came here to change. */
  const [revising, setRevising] = useState<SavedQuote | null>(null);
  const { state, dispatch, problem, retry, loading, handleConfirm, variants, confirming } = checker;
  return (
    <>
      <Suspense fallback={null}>
        <PurchaseFromLink onFound={checker.startWith} />
        <RestoreSavedQuote
          onFound={(quote) => {
            setRevising(quote);
            checker.restore(quote);
          }}
        />
      </Suspense>
      <PageHeader {...copy[state.stage]} />
      {state.stage === "entry" && (
        <QuoteEntry
          quote={state.quote}
          variants={variants}
          confirming={confirming}
          onVariantChange={checker.changeVariant}
          onPurchaseChange={checker.changePurchase}
          problem={problem}
          onRetry={retry}
          loading={loading}
          onAmountChange={(lineId, amount) => dispatch({ type: "amountChanged", lineId, amount })}
          onConfirm={handleConfirm}
        />
      )}
      {state.stage === "result" && (
        <QuoteResult
          quote={state.quote}
          onEdit={() => dispatch({ type: "edit" })}
          keep={
            <SaveQuote
              check={state.quote}
              // Another car is another quote.
              revising={
                revising?.check.fair.variantId === state.quote.fair.variantId ? revising : undefined
              }
              onSaved={(saved) => router.push(savedQuoteHref(saved.id))}
            />
          }
        />
      )}
    </>
  );
}
