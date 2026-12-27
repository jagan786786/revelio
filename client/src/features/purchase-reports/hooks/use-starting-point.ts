"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";

import { isLiveApi, quoteRequestQuery, savedQuoteQuery } from "@/services/fairquote";
import { fromQuoteRequest, fromSavedQuote, type StartingPoint } from "../lib/from-quote";

export type Starting =
  | { status: "none" }
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; start: StartingPoint };

/** The accepted quote named in the address (see lib/links), read for its amounts. */
export function useStartingPoint(): { starting: Starting; close: () => void } {
  const { sessionId } = useAuth();
  const [{ quote, version, request }, setParams] = useQueryStates(
    { quote: parseAsString, version: parseAsInteger, request: parseAsString },
    { history: "push" },
  );
  const ready = isLiveApi() && Boolean(sessionId);
  const saved = useQuery({
    ...savedQuoteQuery(sessionId, quote ?? "", version),
    enabled: ready && quote !== null,
  });
  const offer = useQuery({
    ...quoteRequestQuery(sessionId, request ?? ""),
    enabled: ready && quote === null && request !== null,
  });
  return {
    starting: startingFrom(),
    close: () => void setParams({ quote: null, version: null, request: null }),
  };

  function startingFrom(): Starting {
    if (quote === null && request === null) return { status: "none" };
    const { error } = quote === null ? offer : saved;
    if (saved.data) return { status: "ready", start: fromSavedQuote(saved.data) };
    if (offer.data) {
      const start = fromQuoteRequest(offer.data);
      return start
        ? { status: "ready", start }
        : { status: "failed", message: "No price was chosen on this request." };
    }
    return error ? { status: "failed", message: error.message } : { status: "loading" };
  }
}
