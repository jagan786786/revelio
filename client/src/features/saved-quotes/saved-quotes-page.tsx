"use client";

import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { isLiveApi } from "@/services/fairquote";
import { QuoteDetail } from "./components/quote-detail";
import { QuoteList } from "./components/quote-list";

/** The buyer's own quotes: the list, or (?quote=…&version=…) one of them. */
export function SavedQuotesPage() {
  const [{ quote, version }, open] = useQueryStates(
    { quote: parseAsString, version: parseAsInteger },
    { history: "push" },
  );
  if (!isLiveApi()) {
    return (
      <>
        <PageHeader title="Saved quotes" />
        <NeedsLiveApi what="Saving quotes" />
      </>
    );
  }
  return quote ? (
    <QuoteDetail
      key={quote}
      id={quote}
      version={version}
      onVersion={(next) => void open({ version: next })}
      onClose={() => void open({ quote: null, version: null })}
    />
  ) : (
    <QuoteList />
  );
}
