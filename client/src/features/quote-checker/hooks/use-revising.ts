"use client";

import { useState } from "react";

import type { SavedQuote } from "@/services/fairquote";

/**
 * The saved quote the buyer came here to change. Two copies, kept apart: the version their draft
 * started from, and the newest one the server has told us about. The draft is only ever replaced
 * when they open another quote or ask for it; a newer version by itself is just reported.
 */
export function useRevising(open: (quote: SavedQuote) => void) {
  const [base, setBase] = useState<SavedQuote | null>(null);
  const [server, setServer] = useState<SavedQuote | null>(null);
  const start = (quote: SavedQuote) => {
    setBase(quote);
    open(quote);
  };
  const newer =
    base && server?.id === base.id && server.currentVersion > base.currentVersion ? server : null;
  return {
    base,
    /** Saved since, on another device or in another tab. */
    newer,
    loaded: (quote: SavedQuote) => {
      setServer(quote);
      if (quote.id !== base?.id) start(quote);
    },
    /** Their draft goes on top of it: the next save is the version after. */
    keepMine: () => newer && setBase(newer),
    /** Their draft is dropped. */
    openNewer: () => newer && start(newer),
    saved: setBase,
  };
}
