"use client";

import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useEffectEvent } from "react";
import { toast } from "sonner";

import { useSavedQuote } from "@/features/saved-quotes";
import type { SavedQuote } from "@/services/fairquote";

/** Opens the saved quote in the address (?quote=…) to change it. In <Suspense>: it reads the URL. */
export function RestoreSavedQuote({ onFound }: { onFound: (quote: SavedQuote) => void }) {
  const [id] = useQueryState("quote", parseAsString);
  const { data, error } = useSavedQuote(id);
  const found = useEffectEvent(onFound);
  const version = data?.version;
  // Once for a version: asked for again in the background, it must not undo what they typed.
  useEffect(() => {
    if (data) found(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.id, version]);
  useEffect(() => {
    if (error) toast.error(error.message);
  }, [error]);
  return null;
}
