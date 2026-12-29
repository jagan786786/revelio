"use client";

import { useRouter } from "next/navigation";
import { Suspense } from "react";

import { SaveQuote, savedQuoteHref } from "@/features/saved-quotes";
import { PageHeader } from "@/components/shared/page-header";
import { RestoreSavedQuote } from "./components/restore-saved-quote";
import { PurchaseFromLink } from "./components/purchase-from-link";
import { QuoteResult } from "./components/quote-result";
import { NewerVersionNotice } from "./components/newer-version-notice";
import { QuoteEntry } from "./components/quote-entry";
import { useQuoteChecker } from "./hooks/use-quote-checker";
import { useRevising } from "./hooks/use-revising";

const copy = {
  entry: {
    title: "Check a quote",
    description:
      "Step 1 of 2 · Copy in the amounts from your dealer’s proforma. Lines above fair turn red as you type.",
  },
  result: {
    title: "Your quote, checked",
    description:
      "Step 2 of 2 · Every charge next to its fair amount, with a reason and a calm way to ask about it.",
  },
} as const;

export function QuoteCheckerPage() {
  const checker = useQuoteChecker();
  const router = useRouter();
  const { base, newer, loaded, keepMine, openNewer, saved } = useRevising(checker.restore);
  const { state, dispatch, problem, retry, loading, handleConfirm, variants, confirming } = checker;
  // Another car is another quote.
  const revising = base?.check.fair.variantId === state.quote.fair.variantId ? base : undefined;
  return (
    <>
      <Suspense fallback={null}>
        <PurchaseFromLink onFound={checker.startWith} />
        <RestoreSavedQuote onLoaded={loaded} />
      </Suspense>
      <PageHeader {...copy[state.stage]} />
      {newer && revising && (
        <NewerVersionNotice newer={newer} onKeepMine={keepMine} onOpenNewer={openNewer} />
      )}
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
              revising={revising}
              onSaved={(quote) => {
                if (revising) saved(quote);
                router.push(savedQuoteHref(quote.id));
              }}
            />
          }
        />
      )}
    </>
  );
}
