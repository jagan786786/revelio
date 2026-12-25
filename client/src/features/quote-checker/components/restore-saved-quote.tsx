"use client";

import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useEffectEvent } from "react";
import { toast } from "sonner";

import { useSavedQuote } from "@/features/saved-quotes";
import type { SavedQuote } from "@/services/fairquote";

/**
 * Reads the saved quote in the address (?quote=…) and reports it, and every newer version that is
 * found later. What to do with those is the page's to say. In <Suspense>: it reads the URL.
 */
export function RestoreSavedQuote({ onLoaded }: { onLoaded: (quote: SavedQuote) => void }) {
  const [id] = useQueryState("quote", parseAsString);
  const { data, error } = useSavedQuote(id);
  const loaded = useEffectEvent(onLoaded);
  useEffect(() => {
    if (data) loaded(data);
  }, [data]);
  useEffect(() => {
    if (error) toast.error(error.message);
  }, [error]);
  return null;
}
