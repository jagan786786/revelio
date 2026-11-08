"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import type { QuoteCheck } from "@/services/fairquote";

const STORAGE_KEY = "fairquote:quote-check";

type QuoteCheckContextValue = {
  /** The quote the buyer last reviewed, or `null` if they haven't checked one yet. */
  quoteCheck: QuoteCheck | null;
  saveQuoteCheck: (quoteCheck: QuoteCheck) => void;
  clearQuoteCheck: () => void;
};

const QuoteCheckContext = createContext<QuoteCheckContextValue | null>(null);

function readStoredQuote(): QuoteCheck | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QuoteCheck) : null;
  } catch {
    return null;
  }
}

function writeStoredQuote(quoteCheck: QuoteCheck | null) {
  try {
    if (quoteCheck) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(quoteCheck));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode, embedded frames); state still lives in memory.
  }
}

export function QuoteCheckProvider({ children }: { children: ReactNode }) {
  const [quoteCheck, setQuoteCheck] = useState<QuoteCheck | null>(null);

  // Restore after hydration so server and first client render match. sessionStorage is
  // unreadable during the server render, so reading it while rendering would desync
  // hydration; this single post-hydration update is deliberate and runs once.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setQuoteCheck(readStoredQuote()), []);

  const saveQuoteCheck = useCallback((next: QuoteCheck) => {
    setQuoteCheck(next);
    writeStoredQuote(next);
  }, []);

  const clearQuoteCheck = useCallback(() => {
    setQuoteCheck(null);
    writeStoredQuote(null);
  }, []);

  const value = useMemo(
    () => ({ quoteCheck, saveQuoteCheck, clearQuoteCheck }),
    [quoteCheck, saveQuoteCheck, clearQuoteCheck],
  );

  return <QuoteCheckContext.Provider value={value}>{children}</QuoteCheckContext.Provider>;
}

export function useQuoteCheck() {
  const context = useContext(QuoteCheckContext);
  if (!context) throw new Error("useQuoteCheck must be used inside <QuoteCheckProvider>.");
  return context;
}
