"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { onStorageOwnerChange, userSessionStorage } from "@/lib/user-storage";
import type { QuoteCheck } from "@/services/fairquote";

/** This tab only, this user only (see lib/user-storage). */
const STORAGE_NAME = "quote-check";

type QuoteCheckContextValue = {
  /** The quote the buyer last reviewed, or `null` if they haven't checked one yet. */
  quoteCheck: QuoteCheck | null;
  saveQuoteCheck: (quoteCheck: QuoteCheck) => void;
  clearQuoteCheck: () => void;
};

const QuoteCheckContext = createContext<QuoteCheckContextValue | null>(null);

function readStoredQuote(): QuoteCheck | null {
  try {
    const raw = userSessionStorage.get(STORAGE_NAME);
    return raw ? (JSON.parse(raw) as QuoteCheck) : null;
  } catch {
    return null;
  }
}

function writeStoredQuote(quoteCheck: QuoteCheck | null) {
  if (quoteCheck) userSessionStorage.set(STORAGE_NAME, JSON.stringify(quoteCheck));
  else userSessionStorage.remove(STORAGE_NAME);
}

export function QuoteCheckProvider({ children }: { children: ReactNode }) {
  const [quoteCheck, setQuoteCheck] = useState<QuoteCheck | null>(null);

  // Restore after hydration so server and first client render match. sessionStorage is
  // unreadable during the server render, so reading it while rendering would desync
  // hydration; this single post-hydration update is deliberate and runs once.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setQuoteCheck(readStoredQuote()), []);
  // Another user signed in (or nobody is): show only what belongs to whoever is now signed in.
  useEffect(() => onStorageOwnerChange(() => setQuoteCheck(readStoredQuote())), []);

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
